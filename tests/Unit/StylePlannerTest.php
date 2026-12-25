<?php

namespace Tests\Unit;

use App\Services\Video\StylePlanner;
use Prism\Prism\Facades\Prism;
use Prism\Prism\Testing\TextResponseFake;
use Tests\TestCase;

class StylePlannerTest extends TestCase
{
    /**
     * One word every half second.
     *
     * @return array<string, mixed>
     */
    private function captions(string $speech): array
    {
        $words = [];

        foreach (explode(' ', $speech) as $index => $word) {
            $words[] = ['text' => $word, 'start' => $index * 0.5, 'end' => $index * 0.5 + 0.4, 'highlight' => false];
        }

        return ['items' => [['text' => $speech, 'start' => 0, 'end' => count($words) * 0.5, 'words' => $words]]];
    }

    /**
     * @param  list<array<string, mixed>>  $beats
     */
    private function fakeModel(array $beats): void
    {
        Prism::fake([TextResponseFake::make()->withText('```json'."\n".json_encode(['beats' => $beats])."\n".'```')]);
    }

    public function test_a_single_spoken_word_gets_time_to_be_read(): void
    {
        $this->fakeModel([['type' => 'word', 'from' => 2, 'to' => 2, 'text' => 'dinheiro']]);

        $beats = (new StylePlanner)->plan('backdrop', $this->captions('você perde dinheiro todo santo dia sem saber'), 4.0, 'pt');

        $this->assertCount(1, $beats);
        $this->assertSame('dinheiro', $beats[0]['text']);
        $this->assertSame(1.0, $beats[0]['start']);
        $this->assertEqualsWithDelta(2.1, $beats[0]['end'], 0.001);
    }

    public function test_beats_that_were_not_said_are_dropped(): void
    {
        $this->fakeModel([
            ['type' => 'number', 'from' => 0, 'to' => 2, 'text' => 'dos clientes', 'value' => '99%'],
            ['type' => 'card', 'from' => 0, 'to' => 3, 'text' => 'garantia de resultado imediato'],
            ['type' => 'number', 'from' => 4, 'to' => 6, 'text' => 'clientes', 'value' => '87%'],
        ]);

        $beats = (new StylePlanner)->plan('cards', $this->captions('hoje eu vou falar que 87% dos clientes voltam sempre aqui'), 5.5, 'pt');

        $this->assertCount(1, $beats);
        $this->assertSame('87%', $beats[0]['value']);
    }

    public function test_crowded_beats_never_overlap(): void
    {
        $this->fakeModel(array_map(fn (int $index): array => [
            'type' => 'word', 'from' => $index, 'to' => $index, 'text' => 'palavra'.$index,
        ], range(0, 9)));

        $speech = implode(' ', array_map(fn (int $index): string => 'palavra'.$index, range(0, 9)));
        $beats = (new StylePlanner)->plan('backdrop', $this->captions($speech), 5.0, 'pt');

        $this->assertGreaterThan(1, count($beats));

        foreach (array_slice($beats, 1) as $index => $beat) {
            $this->assertGreaterThanOrEqual($beats[$index]['end'], $beat['start']);
            $this->assertLessThanOrEqual(5.0, $beat['end']);
        }
    }

    public function test_it_still_plans_without_the_model(): void
    {
        Prism::fake([TextResponseFake::make()->withText('no json here')]);

        $beats = (new StylePlanner)->plan('paper', $this->captions('você perde dinheiro todo santo dia sem saber porque nunca anotou nada'), 6.0, 'pt');

        $this->assertNotEmpty($beats);
        $this->assertSame('mark', $beats[0]['type']);
        $this->assertGreaterThanOrEqual(1.8, round($beats[0]['end'] - $beats[0]['start'], 3));
    }
}
