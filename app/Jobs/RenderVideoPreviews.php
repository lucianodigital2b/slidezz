<?php

namespace App\Jobs;

use App\Models\VideoProject;
use App\Services\Rendering\VideoRenderer;
use App\Services\Video\TimelineRules;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;

class RenderVideoPreviews implements ShouldQueue
{
    use Queueable;

    public int $timeout = 1800;

    public int $tries = 1;

    public function __construct(public VideoProject $videoProject)
    {
        $this->onQueue(config('services.remotion.queue'));
    }

    public function handle(VideoRenderer $renderer): void
    {
        $project = $this->videoProject;
        $tempStills = [];

        try {
            $timeline = $project->timeline;

            if (empty($timeline['clips'])) {
                throw new \RuntimeException('A timeline precisa ter clipes para gerar previews.');
            }

            $totalDuration = TimelineRules::totalDuration($timeline);
            $frames = $this->previewFrames($timeline, $totalDuration);

            $props = [
                'format' => $project->format,
                'timeline' => $timeline,
                'fontBaseUrl' => url('/fonts/breakdown'),
            ];

            $tempStills = $renderer->stills($props, $frames);

            $disk = Storage::disk(config('filesystems.media_disk'));
            $paths = [];

            foreach ($tempStills as $index => $tempStill) {
                $relative = $project->storageDirectory().'/preview-'.now()->format('YmdHis').'-'.($index + 1).'.jpg';
                $stream = fopen($tempStill, 'r');

                if ($stream === false) {
                    throw new \RuntimeException('Could not read the generated preview still.');
                }

                $disk->put($relative, $stream, 'public');

                if (is_resource($stream)) {
                    fclose($stream);
                }

                $paths[] = $relative;
            }

            foreach ($project->preview_paths ?? [] as $oldPath) {
                $disk->delete($oldPath);
            }

            $project->update([
                'preview_paths' => $paths,
                'preview_status' => 'done',
            ]);
        } catch (\Throwable $e) {
            Log::error('[Video] Preview render failed', [
                'video_project_id' => $project->id,
                'message' => $e->getMessage(),
                'class' => $e::class,
            ]);

            $project->update(['preview_status' => 'failed']);
        } finally {
            if ($tempStills !== []) {
                File::deleteDirectory(dirname($tempStills[0]));
            }
        }
    }

    /**
     * @param  array<string, mixed>  $timeline
     * @return list<int>
     */
    private function previewFrames(array $timeline, float $totalDuration): array
    {
        $beats = $timeline['beats'] ?? [];
        $frames = [];

        if ($beats !== []) {
            $count = min(3, count($beats));
            $indexes = $this->spreadIndexes(count($beats), $count);

            foreach ($indexes as $index) {
                $beat = $beats[$index];
                $mid = ((float) $beat['start'] + (float) $beat['end']) / 2;
                $frames[] = $this->frameAt($mid, $totalDuration);
            }
        }

        // The person approving the edit has to see at least one of the cutaways.
        if (($timeline['broll'] ?? []) !== []) {
            $insert = $timeline['broll'][0];
            $frame = $this->frameAt(((float) $insert['start'] + (float) $insert['end']) / 2, $totalDuration);
            $frames = array_values(array_unique([...array_slice($frames, 0, 2), $frame]));
        }

        $fallbacks = [0.15, 0.50, 0.85];

        foreach ($fallbacks as $percent) {
            $candidate = $this->frameAt($totalDuration * $percent, $totalDuration);

            if (! in_array($candidate, $frames, true)) {
                $frames[] = $candidate;
            }
        }

        if (count($frames) < 3) {
            $padFrame = $frames[0] ?? 0;

            while (count($frames) < 3) {
                $frames[] = $padFrame;
            }
        }

        return array_slice(array_values($frames), 0, 3);
    }

    private function frameAt(float $seconds, float $totalDuration): int
    {
        $frame = (int) floor($seconds * 30);
        $max = max(0, (int) floor($totalDuration * 30) - 1);

        return min(max(0, $frame), $max);
    }

    /**
     * @return list<int>
     */
    private function spreadIndexes(int $total, int $count): array
    {
        if ($total <= $count) {
            return range(0, $total - 1);
        }

        $indexes = [];

        for ($i = 0; $i < $count; $i++) {
            $indexes[] = (int) floor($i * ($total - 1) / max(1, $count - 1));
        }

        return array_values(array_unique($indexes));
    }
}
