<?php

namespace Tests\Feature;

use App\Jobs\AutoEditRecording;
use App\Jobs\RenderVideoPreviews;
use App\Models\VideoProject;
use App\Services\Video\AutoEditPlanner;
use App\Services\Video\GroqTranscriber;
use App\Services\Video\RecordingNormalizer;
use App\Services\Video\SpeakerMatte;
use App\Services\Video\StylePlanner;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Storage;
use Mockery\MockInterface;
use Tests\TestCase;

class StyledAutoEditTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        config(['filesystems.media_disk' => 'public', 'services.matte.max_seconds' => 180]);
        Storage::fake('public');
        Queue::fake();

        $this->mock(RecordingNormalizer::class, fn (MockInterface $mock) => $mock
            ->shouldReceive('normalize')->andReturnUsing(fn (): string => $this->tempFile('normalized')));
        $this->mock(GroqTranscriber::class, function (MockInterface $mock): void {
            $mock->shouldReceive('isConfigured')->andReturnTrue();
            $mock->shouldReceive('probeDuration')->andReturn(8.0);
            $mock->shouldReceive('transcribe')->andReturn(['text' => 'oi', 'language' => 'pt', 'duration' => 8.0, 'words' => []]);
        });
        $this->mock(AutoEditPlanner::class, fn (MockInterface $mock) => $mock->shouldReceive('plan')->andReturn([
            'keep' => [['start' => 1.0, 'end' => 4.0], ['start' => 5.0, 'end' => 8.0]],
            'zooms' => [['start' => 2.8, 'end' => 4.5]],
            'captions' => [['text' => 'oi', 'start' => 3.1, 'end' => 3.5, 'words' => [
                ['text' => 'oi', 'start' => 3.1, 'end' => 3.5, 'highlight' => false],
            ]]],
        ]));
        $this->mock(StylePlanner::class, fn (MockInterface $mock) => $mock->shouldReceive('plan')->andReturn([
            ['id' => 'b1', 'type' => 'word', 'start' => 3.1, 'end' => 4.2, 'text' => 'oi'],
        ]));
    }

    private function tempFile(string $contents): string
    {
        $path = tempnam(sys_get_temp_dir(), 'styled_');
        file_put_contents($path, $contents);

        return $path;
    }

    private function editWith(string $template): VideoProject
    {
        $video = VideoProject::factory()->create([
            'template' => $template,
            'auto_edit_status' => 'pending',
            'source_recording_path' => 'raw/recording.mov',
        ]);
        Storage::disk('public')->put('raw/recording.mov', 'raw');

        app()->call([new AutoEditRecording($video), 'handle']);

        return $video->fresh();
    }

    public function test_a_template_produces_a_styled_timeline_and_queues_previews(): void
    {
        $this->mock(SpeakerMatte::class, function (MockInterface $mock): void {
            $mock->shouldReceive('isConfigured')->andReturnTrue();
            $mock->shouldReceive('run')->once()->andReturnUsing(fn (): string => $this->tempFile('matte'));
        });

        $video = $this->editWith('backdrop');

        $this->assertNull($video->auto_edit_error);
        $this->assertSame('done', $video->auto_edit_status);
        $this->assertSame('pending', $video->preview_status);
        $this->assertSame('backdrop', $video->timeline['style']['id']);
        $this->assertSame('oi', $video->timeline['beats'][0]['text']);
        $this->assertSame($video->matteUrl(), $video->timeline['clips'][0]['matteSrc']);
        Storage::disk('public')->assertExists([$video->matte_path, $video->source_recording_path]);
        Storage::disk('public')->assertMissing('raw/recording.mov');
        Queue::assertPushed(RenderVideoPreviews::class);
    }

    public function test_captions_keep_the_edited_video_times(): void
    {
        $this->mock(SpeakerMatte::class, fn (MockInterface $mock) => $mock->shouldNotReceive('run'));

        $video = $this->editWith('cards');

        $this->assertSame(3.1, $video->timeline['captions']['items'][0]['start']);
        $this->assertSame(6.0, round(array_sum(array_column($video->timeline['clips'], 'duration')), 3));
        $this->assertGreaterThanOrEqual(0.5, min(array_column($video->timeline['clips'], 'duration')));
        $this->assertTrue(collect($video->timeline['clips'])->contains('punchIn', true));
    }

    public function test_a_failed_cutout_does_not_lose_the_edit(): void
    {
        $this->mock(SpeakerMatte::class, function (MockInterface $mock): void {
            $mock->shouldReceive('isConfigured')->andReturnTrue();
            $mock->shouldReceive('run')->andThrow(new \RuntimeException('no GPU'));
        });

        $video = $this->editWith('backdrop');

        $this->assertSame('done', $video->auto_edit_status);
        $this->assertArrayNotHasKey('matteSrc', $video->timeline['clips'][0]);
    }
}
