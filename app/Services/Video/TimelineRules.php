<?php

namespace App\Services\Video;

use App\Models\VideoProject;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class TimelineRules
{
    /**
     * Shared validation rules for saving a full timeline through the web editor.
     *
     * @return array<string, mixed>
     */
    public static function timelineRules(\Closure $hostedMedia): array
    {
        return [
            'timeline' => ['required', 'array'],
            'timeline.clips' => ['present', 'array', 'max:100'],
            'timeline.clips.*.id' => ['required', 'string', 'max:64'],
            'timeline.clips.*.type' => ['required', Rule::in(['image', 'video'])],
            'timeline.clips.*.src' => ['required', 'string', 'max:2048', $hostedMedia],
            'timeline.clips.*.duration' => ['required', 'numeric', 'between:0.5,60'],
            'timeline.clips.*.trimStart' => ['nullable', 'numeric', 'between:0,3600'],
            'timeline.clips.*.transition' => ['required', Rule::in(VideoProject::TRANSITIONS)],
            'timeline.clips.*.text' => ['nullable', 'string', 'max:300'],
            'timeline.clips.*.textPosition' => ['required', Rule::in(VideoProject::TEXT_POSITIONS)],
            'timeline.clips.*.zoom' => ['boolean'],
            'timeline.clips.*.punchIn' => ['sometimes', 'boolean'],
            'timeline.clips.*.muted' => ['boolean'],
            'timeline.clips.*.matteSrc' => ['nullable', 'string', 'max:2048', $hostedMedia],
            'timeline.audio' => ['nullable', 'array'],
            'timeline.audio.src' => ['required_with:timeline.audio', 'string', 'max:2048', $hostedMedia],
            'timeline.audio.volume' => ['required_with:timeline.audio', 'numeric', 'between:0,1'],
            'timeline.captions' => ['nullable', 'array'],
            'timeline.captions.enabled' => ['required_with:timeline.captions', 'boolean'],
            'timeline.captions.style' => ['required_with:timeline.captions', Rule::in(['bold', 'clean'])],
            'timeline.captions.position' => ['required_with:timeline.captions', Rule::in(VideoProject::TEXT_POSITIONS)],
            'timeline.captions.items' => ['required_with:timeline.captions', 'array'],
            'timeline.captions.items.*.text' => ['required', 'string', 'max:300'],
            'timeline.captions.items.*.start' => ['required', 'numeric', 'min:0'],
            'timeline.captions.items.*.end' => ['required', 'numeric', 'gt:timeline.captions.items.*.start'],
            'timeline.captions.items.*.words' => ['present', 'array'],
            'timeline.captions.items.*.words.*.text' => ['required', 'string', 'max:100'],
            'timeline.captions.items.*.words.*.start' => ['required', 'numeric', 'min:0'],
            'timeline.captions.items.*.words.*.end' => ['required', 'numeric', 'gt:timeline.captions.items.*.words.*.start'],
            'timeline.captions.items.*.words.*.highlight' => ['boolean'],
            'timeline.style' => ['nullable', 'array'],
            'timeline.style.id' => ['required_with:timeline.style', Rule::in(VideoStyles::STYLE_IDS)],
            'timeline.style.accent' => ['required_with:timeline.style', 'string', 'max:7', 'regex:/^#[0-9A-Fa-f]{6}$/'],
            'timeline.beats' => ['nullable', 'array', 'max:60'],
            'timeline.beats.*.id' => ['required', 'string', 'max:64'],
            'timeline.beats.*.type' => ['required', Rule::in(['word', 'card', 'number', 'checklist', 'mark'])],
            'timeline.beats.*.start' => ['required', 'numeric', 'min:0'],
            'timeline.beats.*.end' => ['required', 'numeric', 'min:0'],
            'timeline.beats.*.text' => ['nullable', 'string', 'max:80'],
            'timeline.beats.*.value' => ['nullable', 'string', 'max:40'],
            'timeline.beats.*.items' => ['nullable', 'array', 'max:4'],
            'timeline.beats.*.items.*' => ['nullable', 'string', 'max:40'],
            'timeline.broll' => ['nullable', 'array', 'max:40'],
            'timeline.broll.*.id' => ['required', 'string', 'max:64'],
            'timeline.broll.*.clipId' => ['required', 'integer'],
            'timeline.broll.*.src' => ['required', 'string', 'max:2048', $hostedMedia],
            'timeline.broll.*.start' => ['required', 'numeric', 'min:0'],
            'timeline.broll.*.end' => ['required', 'numeric', 'min:0'],
            'timeline.broll.*.trimStart' => ['nullable', 'numeric', 'between:0,3600'],
        ];
    }

    /**
     * @param  list<array<string, mixed>>  $inserts
     * @return list<array<string, mixed>>
     */
    public static function normalizeBroll(array $inserts): array
    {
        $normalized = array_map(fn (array $insert): array => [
            'id' => (string) ($insert['id'] ?? Str::uuid()),
            'clipId' => (int) $insert['clipId'],
            'src' => (string) $insert['src'],
            'start' => (float) $insert['start'],
            'end' => max((float) $insert['start'] + 0.3, (float) $insert['end']),
            'trimStart' => (float) ($insert['trimStart'] ?? 0),
        ], array_values($inserts));

        usort($normalized, fn (array $a, array $b): int => $a['start'] <=> $b['start']);

        return $normalized;
    }

    /**
     * What is wrong with a list of b-roll inserts sent by an agent, or null when it can be used.
     *
     * @param  list<array<string, mixed>>  $inserts
     */
    public static function brollProblem(array $inserts, float $outputDuration): ?string
    {
        usort($inserts, fn (array $a, array $b): int => $a['start'] <=> $b['start']);

        foreach ($inserts as $index => $insert) {
            $label = "B-roll clip {$insert['clipId']} ({$insert['start']}s to {$insert['end']}s)";
            $length = $insert['end'] - $insert['start'];

            if ($length < 0.99 || $length > 8.01) {
                return "{$label} must stay on screen between 1 and 8 seconds.";
            }

            if ($insert['end'] > $outputDuration + 0.05) {
                return "{$label} ends after the video, which has ".round($outputDuration, 2).' seconds.';
            }

            if ($index > 0 && $insert['start'] < $inserts[$index - 1]['end']) {
                return "{$label} overlaps the previous b-roll.";
            }
        }

        return null;
    }

    /**
     * @param  array<string, mixed>  $timeline
     * @return array<string, mixed>
     */
    public static function normalizeTimeline(array $timeline): array
    {
        $audio = $timeline['audio'] ?? null;
        $captions = $timeline['captions'] ?? null;
        $style = $timeline['style'] ?? null;
        $beats = $timeline['beats'] ?? null;

        if ($captions !== null) {
            $captions = [
                'enabled' => (bool) ($captions['enabled'] ?? false),
                'style' => (string) ($captions['style'] ?? 'bold'),
                'position' => (string) ($captions['position'] ?? 'center'),
                'items' => array_values(array_map(fn (array $item): array => [
                    'text' => (string) ($item['text'] ?? ''),
                    'start' => (float) ($item['start'] ?? 0),
                    'end' => (float) ($item['end'] ?? 0),
                    'words' => array_values(array_map(fn (array $word): array => [
                        'text' => (string) ($word['text'] ?? ''),
                        'start' => (float) ($word['start'] ?? 0),
                        'end' => (float) ($word['end'] ?? 0),
                        'highlight' => (bool) ($word['highlight'] ?? false),
                    ], $item['words'] ?? [])),
                ], $captions['items'] ?? [])),
            ];
        }

        if ($style !== null) {
            $style = [
                'id' => (string) $style['id'],
                'accent' => (string) $style['accent'],
            ];
        }

        if ($beats !== null) {
            $beats = self::normalizeBeats($beats);
        }

        $normalized = [
            'clips' => array_map(
                fn (array $clip): array => self::clip($clip['type'], $clip['src'], $clip),
                array_values($timeline['clips'] ?? []),
            ),
            'audio' => $audio ? ['src' => $audio['src'], 'volume' => (float) $audio['volume']] : null,
            'captions' => $captions,
        ];

        if ($style !== null) {
            $normalized['style'] = $style;
        }

        if ($beats !== null) {
            $normalized['beats'] = $beats;
        }

        if (! empty($timeline['broll'])) {
            $normalized['broll'] = self::normalizeBroll($timeline['broll']);
        }

        return $normalized;
    }

    /**
     * @param  list<array<string, mixed>>  $beats
     * @return list<array<string, mixed>>
     */
    public static function normalizeBeats(array $beats): array
    {
        return array_values(array_map(function (array $beat): array {
            $normalized = [
                'id' => (string) ($beat['id'] ?? Str::uuid()),
                'type' => (string) $beat['type'],
                'start' => (float) $beat['start'],
                'end' => max((float) $beat['start'] + 0.3, (float) $beat['end']),
                'text' => (string) ($beat['text'] ?? ''),
            ];

            if (array_key_exists('value', $beat) && $beat['value'] !== null) {
                $normalized['value'] = (string) $beat['value'];
            }

            if (array_key_exists('items', $beat) && $beat['items'] !== null) {
                $normalized['items'] = array_values(array_map(fn ($item): string => (string) $item, $beat['items']));
            }

            return $normalized;
        }, $beats));
    }

    /**
     * What is wrong with a list of beats sent by an agent, or null when it can be used.
     *
     * @param  list<array<string, mixed>>  $beats
     */
    public static function beatsProblem(array $beats, float $outputDuration): ?string
    {
        usort($beats, fn (array $a, array $b): int => $a['start'] <=> $b['start']);

        foreach ($beats as $index => $beat) {
            $label = "Beat \"{$beat['text']}\" ({$beat['start']}s to {$beat['end']}s)";

            if ($beat['end'] - $beat['start'] < 0.8) {
                return "{$label} is too short to read: give it at least 0.8 seconds.";
            }

            if ($beat['end'] > $outputDuration + 0.05) {
                return "{$label} ends after the video, which has ".round($outputDuration, 2).' seconds.';
            }

            if ($index > 0 && $beat['start'] < $beats[$index - 1]['end']) {
                return "{$label} overlaps the previous beat. Only one beat can be on screen at a time.";
            }

            if ($beat['type'] === 'number' && trim((string) ($beat['value'] ?? '')) === '') {
                return "{$label} is a number and needs a value.";
            }

            if ($beat['type'] === 'checklist' && count($beat['items'] ?? []) < 2) {
                return "{$label} is a checklist and needs 2 to 4 items.";
            }
        }

        return null;
    }

    /**
     * Seconds of the finished video, as timelineFrames() counts them.
     *
     * @param  array<string, mixed>  $timeline
     */
    public static function totalDuration(array $timeline): float
    {
        $total = 0.0;

        foreach (($timeline['clips'] ?? []) as $index => $clip) {
            $total += (float) ($clip['duration'] ?? 0);

            if ($index > 0 && ($clip['transition'] ?? 'none') !== 'none') {
                $total -= 0.5;
            }
        }

        return max(0.0, $total);
    }

    /**
     * One clip in the shape of `VideoClip` (resources/js/remotion/timeline.ts).
     *
     * @param  'image'|'video'  $type
     * @param  array<string, mixed>  $attributes
     * @return array<string, mixed>
     */
    private static function clip(string $type, string $src, array $attributes = []): array
    {
        $clip = [
            'id' => (string) ($attributes['id'] ?? Str::uuid()),
            'type' => $type,
            'src' => $src,
            'duration' => (float) ($attributes['duration'] ?? 3),
            'trimStart' => (float) ($attributes['trimStart'] ?? 0),
            'transition' => $attributes['transition'] ?? 'fade',
            'text' => (string) ($attributes['text'] ?? ''),
            'textPosition' => $attributes['textPosition'] ?? 'center',
            'zoom' => (bool) ($attributes['zoom'] ?? false),
            'muted' => (bool) ($attributes['muted'] ?? false),
        ];

        if ($type === 'video' && (bool) ($attributes['punchIn'] ?? false)) {
            $clip['punchIn'] = true;
        }

        if (array_key_exists('matteSrc', $attributes) && $attributes['matteSrc'] !== null) {
            $clip['matteSrc'] = (string) $attributes['matteSrc'];
        }

        return $clip;
    }
}
