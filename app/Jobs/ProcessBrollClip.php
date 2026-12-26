<?php

namespace App\Jobs;

use App\Models\BrollClip;
use App\Services\Broll\BrollDescriber;
use App\Services\Video\GroqTranscriber;
use App\Services\Video\RecordingNormalizer;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Process;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use RuntimeException;

class ProcessBrollClip implements ShouldQueue
{
    use Queueable;

    public int $timeout = 900;

    public int $tries = 1;

    public bool $deleteWhenMissingModels = true;

    public function __construct(public BrollClip $clip)
    {
        $this->queue = (string) config('services.broll.queue', 'default');
    }

    public function handle(RecordingNormalizer $normalizer, GroqTranscriber $probe, BrollDescriber $describer): void
    {
        $originalLocal = null;
        $convertedLocal = null;

        try {
            $originalLocal = $this->downloadToTemp($this->clip->path);
            $descriptionDuration = (float) $this->clip->duration;

            if ($this->clip->thumb_path === null) {
                $duration = $probe->probeDuration($originalLocal);

                if ($duration <= 0 || ! is_readable($originalLocal)) {
                    throw new RuntimeException('Não foi possível ler o b-roll enviado.');
                }

                $maxSeconds = (float) config('services.broll.max_seconds', 180);

                if ($duration > $maxSeconds) {
                    throw new RuntimeException("O b-roll ultrapassa o limite de {$maxSeconds} segundos.");
                }

                $convertedLocal = $normalizer->normalize($originalLocal, broll: true);

                $dimensions = $this->probeDimensions($convertedLocal);
                $thumbLocal = $this->makeThumbnail($convertedLocal, $duration);

                $convertedPath = "broll/{$this->clip->workspace_id}/".Str::uuid().'.mp4';
                $this->uploadLocal($convertedLocal, $convertedPath);

                $thumbPath = "broll/{$this->clip->workspace_id}/".Str::uuid().'.jpg';
                $this->uploadLocal($thumbLocal, $thumbPath);
                @unlink($thumbLocal);

                $bytes = filesize($convertedLocal) ?: 0;

                $originalPath = $this->clip->path;

                $this->clip->update([
                    'path' => $convertedPath,
                    'thumb_path' => $thumbPath,
                    'bytes' => $bytes,
                    'width' => $dimensions['width'],
                    'height' => $dimensions['height'],
                    'orientation' => $dimensions['orientation'],
                    'duration' => $duration,
                ]);

                Storage::disk($this->clip->disk)->delete($originalPath);

                $descriptionDuration = $duration;
            }

            $descriptionPath = $convertedLocal ?? $originalLocal;

            try {
                $metadata = $describer->describe(
                    $descriptionPath,
                    $descriptionDuration,
                    $this->workspaceCustomFolders(),
                    (string) $this->clip->original_name,
                );
            } catch (\Throwable $e) {
                Log::warning('[BrollClip] Description failed; keeping the clip ready with fallback metadata', [
                    'broll_clip_id' => $this->clip->id,
                    'message' => $e->getMessage(),
                ]);

                // A re-sort that fails keeps what an earlier one found.
                $metadata = [];
            }

            $current = $this->clip->fresh();

            if ($current === null) {
                // Deleted while it was being converted: nothing else points at these files.
                Storage::disk($this->clip->disk)->delete(array_filter([$this->clip->path, $this->clip->thumb_path]));

                return;
            }

            // The person may have moved the clip while the model was looking at it.
            if ($current->folder_locked) {
                unset($metadata['folder']);
            }

            $current->update([
                'folder' => $current->folder ?? 'other',
                ...$metadata,
                'status' => 'ready',
                'error' => null,
            ]);
        } catch (\Throwable $e) {
            $this->clip->update([
                'status' => 'failed',
                'error' => Str::limit($e->getMessage(), 1000),
            ]);

            throw $e;
        } finally {
            foreach ([$originalLocal, $convertedLocal] as $local) {
                if (is_string($local) && is_file($local)) {
                    @unlink($local);
                }
            }
        }
    }

    public function failed(\Throwable $e): void
    {
        $this->clip->update([
            'status' => 'failed',
            'error' => Str::limit($e->getMessage(), 1000),
        ]);
    }

    private function downloadToTemp(string $path): string
    {
        $disk = Storage::disk($this->clip->disk);
        $source = $disk->readStream($path);

        if (! is_resource($source)) {
            throw new RuntimeException('Não foi possível baixar o b-roll para processamento.');
        }

        $extension = pathinfo($path, PATHINFO_EXTENSION);
        $target = sys_get_temp_dir().'/slidezz_broll_'.Str::uuid().'.'.($extension ?: 'mp4');
        $destination = fopen($target, 'wb');

        if ($destination === false) {
            fclose($source);

            throw new RuntimeException('Não foi possível criar o arquivo temporário de b-roll.');
        }

        stream_copy_to_stream($source, $destination);

        fclose($destination);
        fclose($source);

        return $target;
    }

    private function uploadLocal(string $localPath, string $remotePath): void
    {
        $stream = fopen($localPath, 'rb');

        if ($stream === false) {
            throw new RuntimeException('Não foi possível abrir o b-roll convertido para upload.');
        }

        $stored = Storage::disk($this->clip->disk)->put($remotePath, $stream, 'public');

        if (is_resource($stream)) {
            fclose($stream);
        }

        if ($stored === false) {
            throw new RuntimeException('Não foi possível salvar o b-roll convertido.');
        }
    }

    private function makeThumbnail(string $localVideoPath, float $duration): string
    {
        $output = sys_get_temp_dir().'/slidezz_broll_thumb_'.Str::uuid().'.jpg';
        $time = sprintf('%.2f', $duration * 0.35);

        $result = Process::path(base_path())->timeout(60)->run([
            config('services.ffmpeg.binary', 'ffmpeg'),
            '-y',
            '-ss',
            $time,
            '-i',
            $localVideoPath,
            '-frames:v',
            '1',
            '-vf',
            'scale=360:-2',
            '-q:v',
            '4',
            $output,
        ]);

        if ($result->failed() || ! is_file($output)) {
            @unlink($output);

            throw new RuntimeException('Não foi possível gerar a miniatura do b-roll.');
        }

        return $output;
    }

    /**
     * @return array{width: int, height: int, orientation: string}
     */
    private function probeDimensions(string $localVideoPath): array
    {
        $ffprobe = str_replace('ffmpeg', 'ffprobe', config('services.ffmpeg.binary', 'ffmpeg'));

        $result = Process::path(base_path())->timeout(30)->run([
            $ffprobe,
            '-v',
            'error',
            '-select_streams',
            'v:0',
            '-show_entries',
            'stream=width,height',
            '-of',
            'csv=s=x:p=0',
            $localVideoPath,
        ]);

        if ($result->failed() || trim($result->output()) === '') {
            throw new RuntimeException('Não foi possível obter as dimensões do b-roll.');
        }

        $parts = array_map('intval', array_pad(explode('x', trim($result->output())), 2, 0));

        return [
            'width' => $parts[0],
            'height' => $parts[1],
            'orientation' => $parts[1] >= $parts[0] ? 'portrait' : 'landscape',
        ];
    }

    /**
     * @return list<string>
     */
    private function workspaceCustomFolders(): array
    {
        return BrollClip::forWorkspace($this->clip->workspace_id)
            ->whereNotNull('folder')
            ->whereNotIn('folder', BrollClip::FOLDERS)
            ->pluck('folder')
            ->unique()
            ->values()
            ->all();
    }
}
