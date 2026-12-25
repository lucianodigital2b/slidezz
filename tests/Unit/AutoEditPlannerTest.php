<?php

namespace Tests\Unit;

use App\Services\Video\AutoEditPlanner;
use ReflectionMethod;
use Tests\TestCase;

class AutoEditPlannerTest extends TestCase
{
    public function test_build_segments_breaks_only_on_sentence_punctuation_or_large_gap(): void
    {
        $planner = new AutoEditPlanner;
        $method = new ReflectionMethod($planner, 'buildSegments');
        $method->setAccessible(true);

        $words = [
            ['word' => 'Olá,', 'start' => 0.0, 'end' => 0.5],
            ['word' => 'mundo', 'start' => 0.6, 'end' => 0.9],
            ['word' => 'fim.', 'start' => 1.0, 'end' => 1.2],
            ['word' => 'teste', 'start' => 1.4, 'end' => 1.6],
            ['word' => 'outro', 'start' => 2.6, 'end' => 2.8],
        ];

        $segments = $method->invoke($planner, $words);

        $this->assertCount(3, $segments);

        $this->assertSame(0, $segments[0]['index']);
        $this->assertSame(0.0, $segments[0]['start']);
        $this->assertSame(1.2, $segments[0]['end']);
        $this->assertSame('Olá, mundo fim.', $segments[0]['text']);

        $this->assertSame(1, $segments[1]['index']);
        $this->assertSame(1.4, $segments[1]['start']);
        $this->assertSame(1.6, $segments[1]['end']);
        $this->assertSame('teste', $segments[1]['text']);

        $this->assertSame(2, $segments[2]['index']);
        $this->assertSame(2.6, $segments[2]['start']);
        $this->assertSame(2.8, $segments[2]['end']);
        $this->assertSame('outro', $segments[2]['text']);
    }

    public function test_remap_converts_source_time_to_output_time(): void
    {
        $keep = [
            ['start' => 1.0, 'end' => 3.0],
            ['start' => 5.0, 'end' => 6.0],
        ];

        $planner = new AutoEditPlanner;

        $this->assertSame(0.0, AutoEditPlanner::remap(1.0, $keep));
        $this->assertSame(2.0, AutoEditPlanner::remap(3.0, $keep));
        $this->assertSame(2.5, AutoEditPlanner::remap(5.5, $keep));
        $this->assertSame(3.0, AutoEditPlanner::remap(6.0, $keep));
        $this->assertNull(AutoEditPlanner::remap(0.5, $keep));
        $this->assertNull(AutoEditPlanner::remap(6.5, $keep));
    }

    public function test_remap_ranges_to_output_is_used_for_zooms(): void
    {
        $planner = new AutoEditPlanner;
        $method = new ReflectionMethod($planner, 'remapRangesToOutput');
        $method->setAccessible(true);

        $keep = [['start' => 1.0, 'end' => 3.0]];

        $output = $method->invoke($planner, [
            ['start' => 1.5, 'end' => 2.5],
        ], $keep);

        $this->assertEquals([
            ['start' => 0.5, 'end' => 1.5],
        ], $output);
    }

    public function test_remap_maps_source_time_to_output_time(): void
    {
        $keep = [
            ['start' => 1.0, 'end' => 4.0],
            ['start' => 6.0, 'end' => 8.0],
        ];

        $this->assertSame(0.0, AutoEditPlanner::remap(1.0, $keep));
        $this->assertSame(3.0, AutoEditPlanner::remap(4.0, $keep));
        $this->assertSame(3.0, AutoEditPlanner::remap(6.0, $keep));
        $this->assertSame(5.0, AutoEditPlanner::remap(8.0, $keep));
        $this->assertNull(AutoEditPlanner::remap(5.5, $keep));
        $this->assertNull(AutoEditPlanner::remap(0.0, $keep));
        $this->assertNull(AutoEditPlanner::remap(9.0, $keep));
    }

    public function test_plan_without_llm(): void
    {
        $planner = new class extends AutoEditPlanner
        {
            protected function deepseekSelection(array $segments): array
            {
                return ['drop' => [], 'emphasis' => [], 'emphasis_words' => []];
            }
        };

        $words = [
            ['word' => 'Olá', 'start' => 0.0, 'end' => 0.4],
            ['word' => 'mundo', 'start' => 0.6, 'end' => 1.0],
            ['word' => 'tipo', 'start' => 1.8, 'end' => 2.0],
            ['word' => 'assim', 'start' => 2.2, 'end' => 2.8],
        ];

        $plan = $planner->plan([
            'text' => 'Olá mundo tipo assim',
            'language' => 'pt',
            'duration' => 3.0,
            'words' => $words,
        ], 3.0, 'pt');

        // The 0.6s gap at 1.6 splits into two utterances.
        $this->assertCount(2, $plan['keep']);
        $this->assertSame(0.0, $plan['keep'][0]['start']);
        $this->assertSame(1.12, $plan['keep'][0]['end']);
        $this->assertSame(1.68, $plan['keep'][1]['start']);
        $this->assertSame(2.92, $plan['keep'][1]['end']);

        // Captions are generated from kept words and remapped.
        $this->assertNotEmpty($plan['captions']);
        $firstCaption = $plan['captions'][0];
        $this->assertSame('Olá mundo', $firstCaption['text']);
        $this->assertCount(2, $firstCaption['words']);
        $this->assertSame(0.0, $firstCaption['words'][0]['start']);
        $this->assertSame(0.6, $firstCaption['words'][1]['start']);
    }

    public function test_captions_move_back_by_what_was_cut(): void
    {
        $planner = new class extends AutoEditPlanner
        {
            protected function deepseekSelection(array $segments): array
            {
                return ['drop' => [], 'emphasis' => [], 'emphasis_words' => []];
            }
        };

        $plan = $planner->plan(['text' => '', 'language' => 'pt', 'duration' => 10.0, 'words' => [
            ['word' => 'primeiro', 'start' => 2.0, 'end' => 3.0],
            ['word' => 'segundo', 'start' => 8.0, 'end' => 9.0],
        ]], 10.0, 'pt');

        $output = array_sum(array_map(fn (array $range): float => $range['end'] - $range['start'], $plan['keep']));

        $this->assertCount(2, $plan['captions']);
        $this->assertLessThan(8.0, $plan['captions'][1]['start']);
        $this->assertLessThanOrEqual(round($output, 3), $plan['captions'][1]['end']);
        $this->assertEqualsWithDelta(AutoEditPlanner::remap(8.0, $plan['keep']), $plan['captions'][1]['start'], 0.001);
    }
}
