<?php

namespace Tests\Feature;

use App\Jobs\ProcessBrollClip;
use App\Models\BrollClip;
use App\Models\Workspace;
use App\Services\Broll\BrollDescriber;
use App\Services\Video\GroqTranscriber;
use App\Services\Video\RecordingNormalizer;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Process;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class ProcessBrollClipTest extends TestCase
{
    use RefreshDatabase;

    private BrollClip $clip;

    protected function setUp(): void
    {
        parent::setUp();

        config(['filesystems.media_disk' => 'public']);
        Storage::fake('public');

        $workspace = Workspace::factory()->create();
        Storage::disk('public')->put('broll/original.mov', 'raw');

        $this->clip = BrollClip::factory()->create([
            'workspace_id' => $workspace->id,
            'disk' => 'public',
            'path' => 'broll/original.mov',
            'thumb_path' => null,
            'status' => 'pending',
            'folder' => null,
            'description' => null,
        ]);

        // ffmpeg writes the thumbnail, ffprobe answers with the size.
        Process::fake(function ($process) {
            $output = $process->command[array_key_last($process->command)];

            if (str_ends_with($output, '.jpg')) {
                file_put_contents($output, 'thumb');

                return Process::result();
            }

            return Process::result('1080x1920');
        });

        $this->mock(GroqTranscriber::class)->shouldReceive('probeDuration')->andReturn(6.0);
        $this->mock(RecordingNormalizer::class)->shouldReceive('normalize')->andReturnUsing(function (): string {
            $path = tempnam(sys_get_temp_dir(), 'broll_test_');
            file_put_contents($path, 'converted');

            return $path;
        });
    }

    /**
     * @return array<string, mixed>
     */
    private function description(): array
    {
        return ['description' => 'A beach at sunset.', 'tags' => ['beach'], 'quality' => 9, 'best_start' => 1.0, 'folder' => 'travel'];
    }

    public function test_converts_describes_and_replaces_the_upload(): void
    {
        $this->mock(BrollDescriber::class)->shouldReceive('describe')->once()->andReturn($this->description());

        app()->call([new ProcessBrollClip($this->clip), 'handle']);

        $clip = $this->clip->fresh();

        $this->assertSame('ready', $clip->status);
        $this->assertSame('travel', $clip->folder);
        $this->assertSame(1080, $clip->width);
        $this->assertSame('portrait', $clip->orientation);
        $this->assertSame(9, $clip->bytes);
        Storage::disk('public')->assertExists([$clip->path, $clip->thumb_path]);
        Storage::disk('public')->assertMissing('broll/original.mov');
    }

    public function test_a_clip_moved_while_it_is_described_stays_where_the_person_put_it(): void
    {
        $this->mock(BrollDescriber::class)->shouldReceive('describe')->once()->andReturnUsing(function (): array {
            BrollClip::whereKey($this->clip->id)->update(['folder' => 'Bali', 'folder_locked' => true]);

            return $this->description();
        });

        app()->call([new ProcessBrollClip($this->clip), 'handle']);

        $this->assertSame('Bali', $this->clip->fresh()->folder);
        $this->assertSame(9, $this->clip->fresh()->quality);
    }

    public function test_a_clip_deleted_while_it_is_described_leaves_no_files(): void
    {
        $this->mock(BrollDescriber::class)->shouldReceive('describe')->once()->andReturnUsing(function (): array {
            BrollClip::whereKey($this->clip->id)->delete();

            return $this->description();
        });

        app()->call([new ProcessBrollClip($this->clip), 'handle']);

        $this->assertSame([], Storage::disk('public')->allFiles());
    }

    public function test_the_clip_is_usable_even_when_the_model_fails(): void
    {
        $this->mock(BrollDescriber::class)->shouldReceive('describe')->andThrow(new \RuntimeException('down'));

        app()->call([new ProcessBrollClip($this->clip), 'handle']);

        $this->assertSame('ready', $this->clip->fresh()->status);
        $this->assertSame('other', $this->clip->fresh()->folder);
    }
}
