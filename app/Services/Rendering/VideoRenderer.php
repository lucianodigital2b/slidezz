<?php

namespace App\Services\Rendering;

use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Process;
use Illuminate\Support\Str;
use RuntimeException;

/**
 * Renders a video timeline to MP4 by shelling out to Remotion
 * (resources/js/remotion/render.mjs), which drives headless Chrome and ffmpeg.
 */
class VideoRenderer
{
    /**
     * @param  array{format: string, timeline: array<string, mixed>}  $props
     * @param  (callable(int): void)|null  $onProgress  Receives 0-100 as frames are rendered.
     * @param  string  $compositionId  Remotion composition id (e.g. SlidezzVideo, BreakdownCover, BreakdownSlide).
     * @param  ?string  $bundlePath  Prebuilt bundle directory; falls back to config when null.
     * @return string Absolute path of a temporary MP4 the caller must move or delete.
     */
    public function render(
        array $props,
        ?callable $onProgress = null,
        string $compositionId = 'SlidezzVideo',
        ?string $bundlePath = null,
    ): string {
        $directory = storage_path('app/private/video-renders');
        File::ensureDirectoryExists($directory);

        $name = (string) Str::uuid();
        $propsPath = "{$directory}/{$name}.json";
        $outputPath = "{$directory}/{$name}.mp4";

        File::put($propsPath, json_encode($props, JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES));

        $command = array_values(array_filter([
            config('services.remotion.node_binary'),
            resource_path('js/remotion/render.mjs'),
            $propsPath,
            $outputPath,
            $bundlePath ?? config('services.remotion.bundle_path'),
        ]));

        try {
            $result = Process::path(base_path())
                ->timeout((int) config('services.remotion.timeout'))
                ->env(array_filter([
                    'REMOTION_CONCURRENCY' => config('services.remotion.concurrency'),
                    'REMOTION_COMPOSITION' => $compositionId,
                ]))
                ->run($command, function (string $type, string $output) use ($onProgress): void {
                    $progress = $type === 'out' ? self::progressFrom($output) : null;

                    if ($onProgress && $progress !== null) {
                        $onProgress($progress);
                    }
                });

            if ($result->failed() || ! is_file($outputPath)) {
                File::delete($outputPath);
                $details = trim($result->errorOutput()) ?: trim($result->output());

                throw new RuntimeException('Video render failed: '.Str::limit($details, 1000));
            }

            return $outputPath;
        } finally {
            File::delete($propsPath);
        }
    }

    /**
     * Renders requested still frames with `node render.mjs --stills`.
     *
     * @param  array<string, mixed>  $props
     * @param  list<int>  $frames
     * @return list<string> Absolute paths to still-0.jpg, still-1.jpg...
     */
    public function stills(array $props, array $frames): array
    {
        $directory = storage_path('app/private/video-renders');
        File::ensureDirectoryExists($directory);

        $name = (string) Str::uuid();
        $propsPath = "{$directory}/{$name}.json";
        $outDir = "{$directory}/{$name}";
        File::ensureDirectoryExists($outDir);

        File::put($propsPath, json_encode($props, JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES));

        $command = array_values(array_filter([
            config('services.remotion.node_binary'),
            resource_path('js/remotion/render.mjs'),
            '--stills',
            $propsPath,
            $outDir,
            implode(',', array_map('intval', $frames)),
            config('services.remotion.bundle_path'),
        ]));

        try {
            $result = Process::path(base_path())
                ->timeout((int) config('services.remotion.timeout'))
                ->env(array_filter([
                    'REMOTION_CONCURRENCY' => config('services.remotion.concurrency'),
                    'REMOTION_COMPOSITION' => 'SlidezzVideo',
                ]))
                ->run($command);

            if ($result->failed()) {
                $details = trim($result->errorOutput()) ?: trim($result->output());

                throw new RuntimeException('Video stills render failed: '.Str::limit($details, 1000));
            }

            $paths = [];

            foreach (array_keys($frames) as $index) {
                $path = $outDir.'/still-'.$index.'.jpg';

                if (! is_file($path)) {
                    throw new RuntimeException("Video stills render did not produce still-{$index}.jpg");
                }

                $paths[] = $path;
            }

            return $paths;
        } catch (\Throwable $e) {
            File::deleteDirectory($outDir);

            throw $e;
        } finally {
            File::delete($propsPath);
        }
    }

    /**
     * Prebuild a Remotion bundle into a directory that can be reused by render().
     */
    public function bundle(string $outDir): void
    {
        $command = [
            config('services.remotion.node_binary'),
            resource_path('js/remotion/render.mjs'),
            '--bundle',
            $outDir,
        ];

        $result = Process::path(base_path())
            ->timeout((int) config('services.remotion.timeout'))
            ->run($command);

        if ($result->failed()) {
            $details = trim($result->errorOutput()) ?: trim($result->output());

            throw new RuntimeException('Remotion bundle failed: '.Str::limit($details, 1000));
        }
    }

    /**
     * The latest `progress:<0-100>` line in a chunk of render.mjs output, if any.
     * A chunk can hold several lines, or none, depending on how stdout was buffered.
     */
    public static function progressFrom(string $output): ?int
    {
        if (! preg_match_all('/^progress:(\d{1,3})\s*$/m', $output, $matches)) {
            return null;
        }

        return min(100, (int) end($matches[1]));
    }
}
