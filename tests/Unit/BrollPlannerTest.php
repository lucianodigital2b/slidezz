<?php

namespace Tests\Unit;

use App\Services\Broll\BrollPlanner;
use Tests\TestCase;

class BrollPlannerTest extends TestCase
{
    public function test_schedule_respects_basic_timing_and_trim(): void
    {
        $clips = [
            10 => [
                'id' => 10,
                'duration' => 6.0,
                'best_start' => 2.0,
                'url' => 'https://cdn.test/clip-10.mp4',
            ],
        ];

        $words = [
            0 => ['index' => 0, 'word' => 'hoje', 'start' => 0.0, 'end' => 0.5],
            1 => ['index' => 1, 'word' => 'vamos', 'start' => 0.6, 'end' => 1.0],
            2 => ['index' => 2, 'word' => 'testar', 'start' => 3.0, 'end' => 3.5],
            3 => ['index' => 3, 'word' => 'praia', 'start' => 3.6, 'end' => 4.0],
        ];

        $inserts = BrollPlanner::schedule(
            [['clip' => 10, 'from' => 2, 'to' => 3]],
            $clips,
            $words,
            [],
            null,
            20.0,
        );

        $this->assertCount(1, $inserts);
        $this->assertSame(3.0, $inserts[0]['start']);
        // The words last one second; a shot needs at least 1.5 to be read.
        $this->assertSame(4.5, $inserts[0]['end']);
        $this->assertSame(2.0, $inserts[0]['trimStart']);
    }

    public function test_schedule_drops_unknown_and_duplicate_clips(): void
    {
        $clips = [
            1 => ['id' => 1, 'duration' => 6.0, 'best_start' => 0.0, 'url' => 'https://cdn.test/1.mp4'],
        ];

        $words = [
            0 => ['index' => 0, 'word' => 'um', 'start' => 3.0, 'end' => 3.5],
            1 => ['index' => 1, 'word' => 'dois', 'start' => 3.6, 'end' => 4.0],
            2 => ['index' => 2, 'word' => 'tres', 'start' => 6.0, 'end' => 6.5],
            3 => ['index' => 3, 'word' => 'quatro', 'start' => 6.6, 'end' => 7.0],
        ];

        $inserts = BrollPlanner::schedule(
            [
                ['clip' => 1, 'from' => 0, 'to' => 1],
                ['clip' => 99, 'from' => 0, 'to' => 1],
                ['clip' => 1, 'from' => 2, 'to' => 3],
            ],
            $clips,
            $words,
            [],
            null,
            20.0,
        );

        $this->assertCount(1, $inserts);
        $this->assertSame(1, $inserts[0]['clipId']);
    }

    public function test_schedule_enforces_speaker_gap_and_total_cap(): void
    {
        $clips = [
            1 => ['id' => 1, 'duration' => 6.0, 'best_start' => 0.0, 'url' => 'https://cdn.test/1.mp4'],
            2 => ['id' => 2, 'duration' => 6.0, 'best_start' => 0.0, 'url' => 'https://cdn.test/2.mp4'],
            3 => ['id' => 3, 'duration' => 6.0, 'best_start' => 0.0, 'url' => 'https://cdn.test/3.mp4'],
        ];

        $words = [
            0 => ['index' => 0, 'word' => 'a', 'start' => 3.0, 'end' => 3.5],
            1 => ['index' => 1, 'word' => 'b', 'start' => 3.6, 'end' => 4.0],
            2 => ['index' => 2, 'word' => 'c', 'start' => 5.0, 'end' => 5.5],
            3 => ['index' => 3, 'word' => 'd', 'start' => 5.6, 'end' => 9.0],
        ];

        $inserts = BrollPlanner::schedule(
            [
                ['clip' => 1, 'from' => 0, 'to' => 1],
                ['clip' => 2, 'from' => 2, 'to' => 3],
                ['clip' => 3, 'from' => 2, 'to' => 3],
            ],
            $clips,
            $words,
            [],
            null,
            10.0,
        );

        $this->assertCount(2, $inserts);
        $this->assertGreaterThanOrEqual(2.0, $inserts[1]['start'] - $inserts[0]['end']);
        $this->assertLessThanOrEqual(10.0 * 0.4 + 0.001, $inserts[0]['end'] - $inserts[0]['start'] + $inserts[1]['end'] - $inserts[1]['start']);
    }

    public function test_beats_no_overlap_backdrop(): void
    {
        $clips = [
            10 => ['id' => 10, 'duration' => 6.0, 'best_start' => 0.0, 'url' => 'https://cdn.test/10.mp4'],
        ];

        $words = [
            0 => ['index' => 0, 'word' => 'palavra', 'start' => 3.0, 'end' => 4.0],
            1 => ['index' => 1, 'word' => 'grande', 'start' => 4.1, 'end' => 5.5],
        ];

        $beats = [
            ['type' => 'word', 'start' => 3.2, 'end' => 4.5],
        ];

        $inserts = BrollPlanner::schedule(
            [['clip' => 10, 'from' => 0, 'to' => 1]],
            $clips,
            $words,
            $beats,
            'backdrop',
            20.0,
        );

        $this->assertCount(1, $inserts);
        $this->assertTrue($inserts[0]['end'] <= 3.2 || $inserts[0]['start'] >= 4.5);
    }

    public function test_trim_start_is_never_negative(): void
    {
        $clips = [
            10 => ['id' => 10, 'duration' => 3.0, 'best_start' => 2.0, 'url' => 'https://cdn.test/10.mp4'],
        ];

        $words = [
            0 => ['index' => 0, 'word' => 'a', 'start' => 3.0, 'end' => 3.5],
            1 => ['index' => 1, 'word' => 'b', 'start' => 3.6, 'end' => 7.0],
        ];

        $inserts = BrollPlanner::schedule(
            [['clip' => 10, 'from' => 0, 'to' => 1]],
            $clips,
            $words,
            [],
            null,
            20.0,
        );

        $this->assertCount(1, $inserts);
        $this->assertGreaterThanOrEqual(0.0, $inserts[0]['trimStart']);
    }
}
