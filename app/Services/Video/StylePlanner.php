<?php

namespace App\Services\Video;

use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use Prism\Prism\Enums\Provider;
use Prism\Prism\Facades\Prism;

/**
 * Turns caption words into styled visual beats used by the Remotion timeline.
 */
class StylePlanner
{
    /**
     * @param  array<string, mixed>  $captions
     * @return list<array<string, mixed>>
     */
    public function plan(string $style, array $captions, float $outputDuration, string $language): array
    {
        $words = $this->indexedWords($captions);

        if ($words === []) {
            return [];
        }

        try {
            $beats = $this->llmBeats($style, $words, $outputDuration, $language);

            if ($beats !== []) {
                return $beats;
            }
        } catch (\Throwable $e) {
            Log::warning('[StylePlanner] LLM beat planning failed; using deterministic fallback', [
                'message' => $e->getMessage(),
            ]);
        }

        return $this->fallbackBeats($style, $words, $outputDuration);
    }

    /**
     * @param  list<array{index: int, word: string, start: float, end: float, highlight: bool}>  $words
     * @return list<array<string, mixed>>
     */
    private function llmBeats(string $style, array $words, float $outputDuration, string $language): array
    {
        $wordList = array_map(fn (array $word): array => [
            'index' => $word['index'],
            'word' => $word['word'],
            'start' => $word['start'],
            'end' => $word['end'],
        ], $words);

        $systemPrompt = <<<'PROMPT'
You are a short-form video motion designer. Given a list of caption words with their output-time indices, choose visual beats for a Remotion template.

Return ONLY a JSON object with this shape:
{"beats":[{"type":"word|card|number|checklist|mark","from":0,"to":2,"text":"exact spoken text","value":"87%","items":["item one","item two"]}]}

The captions already show every spoken word. A beat is a headline on top of them: never a transcription.

Rules:
- from and to are inclusive word indexes from the input list. They define the beat timing: point them at the words where the idea lands.
- type word: the 1 or 2 strongest spoken words, max 14 characters.
- type card: a headline of 2 to 6 words, max 42 characters. Example: "They grow way too fast and your money goes with them" becomes "Your money goes with them".
- type number: for any number that is said. value is the number as written on screen, e.g. "87%", "R$ 5.000", "12"; text is a label of 1 to 5 words.
- type checklist: when the speaker lists things, steps or conditions. text is a title of 2 to 5 words, items has 2 to 4 entries, each max 30 characters.
- type mark: a phrase of 2 to 5 words worth underlining, max 42 characters.
- Pick only the strongest moments, about one beat every 5 seconds. Leave the speaker alone on screen between them.
- Never repeat a beat. Vary the types.
- Beats must be sorted and must not overlap.
- Style preference: backdrop mostly word plus number; cards mostly card, number and checklist; paper mostly mark, word and number.
- Use the speaker's own words and language. Dropping words is fine, adding claims is not.
- Do not end a text in the middle of a phrase.
PROMPT;

        $userPrompt = "Style: {$style}\nOutput duration: {$outputDuration}\nCaption words:\n".json_encode($wordList, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);

        $response = $this->runWithFallback($systemPrompt, $userPrompt);

        return $this->parseBeats($response, $words, $outputDuration);
    }

    private function runWithFallback(string $systemPrompt, string $userPrompt): string
    {
        try {
            return $this->run(Provider::DeepSeek, 'deepseek-chat', $systemPrompt, $userPrompt);
        } catch (\Throwable $e) {
            Log::warning('[StylePlanner] Primary text provider failed; falling back to OpenAI', [
                'message' => $e->getMessage(),
            ]);

            return $this->run(Provider::OpenAI, 'gpt-4o', $systemPrompt, $userPrompt);
        }
    }

    private function run(Provider $provider, string $model, string $systemPrompt, string $userPrompt): string
    {
        return Prism::text()
            ->using($provider, $model)
            ->withSystemPrompt($systemPrompt)
            ->withPrompt($userPrompt)
            ->withClientOptions(['timeout' => 120])
            ->generate()
            ->text;
    }

    /**
     * @param  list<array{index: int, word: string, start: float, end: float, highlight: bool}>  $words
     * @return list<array<string, mixed>>
     */
    private function parseBeats(string $json, array $words, float $outputDuration): array
    {
        $json = trim($json);
        $json = preg_replace('/^```(?:json)?\s*/', '', $json);
        $json = preg_replace('/\s*```$/', '', $json);

        $start = strpos($json, '{');
        $end = strrpos($json, '}');

        if ($start === false || $end === false) {
            throw new \RuntimeException('No JSON object found in StylePlanner response');
        }

        $json = substr($json, $start, $end - $start + 1);
        $data = json_decode($json, true);

        if (! is_array($data) || ! isset($data['beats']) || ! is_array($data['beats'])) {
            throw new \RuntimeException('Invalid JSON from StylePlanner');
        }

        $beats = [];

        foreach ($data['beats'] as $candidate) {
            if (is_array($candidate) && ($beat = $this->beatFrom($candidate, $words)) !== null) {
                $beats[] = $beat;
            }
        }

        return $this->schedule($beats, $outputDuration);
    }

    /**
     * Checks one beat proposed by the model against what was really said.
     *
     * @param  array<string, mixed>  $candidate
     * @param  list<array{index: int, word: string, start: float, end: float, highlight: bool}>  $words
     * @return array<string, mixed>|null
     */
    private function beatFrom(array $candidate, array $words): ?array
    {
        $from = (int) ($candidate['from'] ?? -1);
        $to = max($from, (int) ($candidate['to'] ?? $from));
        $type = $candidate['type'] ?? null;
        $text = is_string($candidate['text'] ?? null) ? trim($candidate['text'], " \t\n.,;:") : '';

        if (! isset($words[$from], $words[$to]) || ! in_array($type, ['word', 'card', 'number', 'checklist', 'mark'], true)) {
            return null;
        }

        if ($text === '' || mb_strlen($text) > ($type === 'word' ? 14 : 48) || ! $this->wasSaid($text, $words)) {
            return null;
        }

        $beat = [
            'id' => (string) Str::uuid(),
            'type' => $type,
            'start' => $words[$from]['start'],
            'end' => $words[$to]['end'],
            'text' => $text,
        ];

        if ($type === 'number') {
            $value = trim((string) ($candidate['value'] ?? ''));
            $digits = preg_replace('/\D/', '', $value);
            $spokenDigits = array_map(fn (array $word): string => (string) preg_replace('/\D/', '', $word['word']), $words);

            if ($digits === '' || mb_strlen($value) > 40 || ! str_contains(implode('', $spokenDigits), $digits)) {
                return null;
            }

            $beat['value'] = $value;
        }

        if ($type === 'checklist') {
            $items = array_values(array_filter(
                array_map(fn (mixed $item): string => is_string($item) ? trim($item) : '', (array) ($candidate['items'] ?? [])),
                fn (string $item): bool => $item !== '' && mb_strlen($item) <= 40 && $this->wasSaid($item, $words),
            ));

            if (count($items) < 2) {
                return null;
            }

            $beat['items'] = array_slice($items, 0, 4);
        }

        return $beat;
    }

    /**
     * Whether most of a phrase comes from the recording. Short rewording is fine, a new claim is not.
     *
     * @param  list<array{index: int, word: string, start: float, end: float, highlight: bool}>  $words
     */
    private function wasSaid(string $text, array $words): bool
    {
        $spoken = array_flip(array_map(fn (array $word): string => $this->normalizeText($word['word']), $words));
        $tokens = array_filter(preg_split('/\s+/', $this->normalizeText($text)) ?: []);
        $heard = array_filter($tokens, fn (string $token): bool => isset($spoken[$token]));

        return $tokens !== [] && count($heard) >= count($tokens) * 0.6;
    }

    /**
     * Gives every beat enough time to be read, one at a time, dropping what does not fit.
     *
     * @param  list<array<string, mixed>>  $beats
     * @return list<array<string, mixed>>
     */
    private function schedule(array $beats, float $outputDuration): array
    {
        usort($beats, fn (array $a, array $b): int => $a['start'] <=> $b['start']);

        $scheduled = [];
        $free = 0.0;

        foreach ($beats as $beat) {
            $minimum = match ($beat['type']) {
                'word' => 1.1,
                'checklist' => 2.6,
                default => 1.8,
            };
            $start = max($beat['start'], $free);
            $end = min($outputDuration, max($start + $minimum, min($beat['end'], $start + 4.5)));

            // Late means the words are already gone; a beat then reads as a mistake.
            if ($start - $beat['start'] > 0.6 || $end - $start < min($minimum, 1.0)) {
                continue;
            }

            $scheduled[] = [...$beat, 'start' => round($start, 3), 'end' => round($end, 3)];
            $free = $end + 0.8;
        }

        return $scheduled;
    }

    /**
     * Without the model: the strongest word of every 3.5 seconds.
     *
     * @param  list<array{index: int, word: string, start: float, end: float, highlight: bool}>  $words
     * @return list<array<string, mixed>>
     */
    private function fallbackBeats(string $style, array $words, float $outputDuration): array
    {
        $type = match ($style) {
            'cards' => 'card',
            'paper' => 'mark',
            default => 'word',
        };
        $strongest = [];

        foreach ($words as $word) {
            $text = trim($word['word'], ' .,;:!?');
            $length = mb_strlen($text);

            if ($length < 4 || $length > 14) {
                continue;
            }

            $window = (int) floor($word['start'] / 3.5);
            $score = $length + ($word['highlight'] ? 100 : 0);

            if ($score > ($strongest[$window]['score'] ?? 0)) {
                $strongest[$window] = ['score' => $score, 'beat' => [
                    'id' => (string) Str::uuid(),
                    'type' => $type,
                    'start' => $word['start'],
                    'end' => $word['end'],
                    'text' => $text,
                ]];
            }
        }

        return $this->schedule(array_column($strongest, 'beat'), $outputDuration);
    }

    /**
     * @param  array<string, mixed>  $captions
     * @return list<array{index: int, word: string, start: float, end: float, highlight: bool}>
     */
    private function indexedWords(array $captions): array
    {
        $words = [];
        $index = 0;

        foreach (($captions['items'] ?? []) as $item) {
            foreach (($item['words'] ?? []) as $word) {
                $words[] = [
                    'index' => $index++,
                    'word' => (string) ($word['text'] ?? ''),
                    'start' => (float) ($word['start'] ?? 0),
                    'end' => (float) ($word['end'] ?? 0),
                    'highlight' => (bool) ($word['highlight'] ?? false),
                ];
            }
        }

        return $words;
    }

    private function normalizeText(string $text): string
    {
        return mb_strtolower(trim(preg_replace('/[^\p{L}\p{N}\s]/u', '', $text)));
    }
}
