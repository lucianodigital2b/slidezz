<?php

namespace App\Jobs;

use App\Models\VideoProject;
use App\Services\Broll\BrollPlanner;
use App\Services\Video\AutoEditPlanner;
use App\Services\Video\GroqTranscriber;
use App\Services\Video\RecordingNormalizer;
use App\Services\Video\SpeakerMatte;
use App\Services\Video\StylePlanner;
use App\Services\Video\TimelineRules;
use App\Services\Video\VideoStyles;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

/**
 * Runs the automatic edit pipeline for a raw talking-head recording:
 * normalize, transcribe with Groq, plan cuts/captions/zooms, and build the
 * styled timeline when a template is selected.
 */
class AutoEditRecording implements ShouldQueue
{
    use Queueable;

    public int $timeout = 3000;

    public int $tries = 1;

    public function __construct(public VideoProject $videoProject)
    {
        $this->onQueue(config('services.remotion.queue'));
    }

    public function handle(
        GroqTranscriber $transcriber,
        AutoEditPlanner $planner,
        RecordingNormalizer $normalizer,
        SpeakerMatte $matte,
        StylePlanner $stylePlanner,
        VideoStyles $videoStyles,
        BrollPlanner $brollPlanner,
    ): void {
        $project = $this->videoProject;
        $rawDiskPath = $project->source_recording_path;
        $rawLocalPath = null;
        $normalizedLocalPath = null;
        $localMediaPath = null;

        try {
            if ($rawDiskPath === null) {
                $this->markFailed('Nenhuma gravação de origem foi enviada.');

                return;
            }

            $rawLocalPath = $this->localCopyOf($rawDiskPath);

            if ($rawLocalPath === null) {
                $this->markFailed('A gravação de origem não pôde ser lida.');

                return;
            }

            $style = null;

            if ($project->template !== null) {
                $style = $videoStyles->resolve($project->template, $project->workspace_id);

                if ($style === null) {
                    throw new \RuntimeException('Template de vídeo inválido.');
                }

                if ($transcriber->probeDuration($rawLocalPath) > 600) {
                    $this->markFailed('O vídeo precisa ter no máximo 10 minutos para edição automática.');

                    return;
                }

                $normalizedLocalPath = $normalizer->normalize($rawLocalPath);
                $localMediaPath = $normalizedLocalPath;

                $newPath = $this->storeLocalFile($project, $normalizedLocalPath, 'normalized', 'mp4');

                $project->update(['source_recording_path' => $newPath]);
                Storage::disk(config('filesystems.media_disk'))->delete($rawDiskPath);
            } else {
                $localMediaPath = $rawLocalPath;
            }

            $project->update(['auto_edit_status' => 'transcribing']);

            $duration = $transcriber->probeDuration($localMediaPath);

            if ($duration > 600) {
                $this->markFailed('O vídeo precisa ter no máximo 10 minutos para edição automática.');

                return;
            }

            if (! $transcriber->isConfigured()) {
                $this->markFailed('Falta configurar a transcrição (GROQ_API_KEY).');

                return;
            }

            $transcript = $transcriber->transcribe($localMediaPath, $project->autoEditLanguage());

            $project->update([
                'transcript' => $transcript,
                'auto_edit_status' => 'planning',
            ]);

            $plan = $planner->plan(
                $transcript,
                $duration,
                $project->autoEditLanguage() ?? 'pt',
            );

            $project->update(['auto_edit_plan' => $plan]);

            if ($style !== null) {
                $timeline = $this->buildStyledTimeline(
                    $project,
                    $plan,
                    $style,
                    $localMediaPath,
                    $stylePlanner,
                    $matte,
                );
            } else {
                $timeline = $this->buildTimeline($project, $plan, $project->autoEditCaptionStyle());
            }

            if ($project->use_broll) {
                $inserts = $brollPlanner->plan($project->workspace_id, $timeline, TimelineRules::totalDuration($timeline));

                if ($inserts !== []) {
                    $timeline['broll'] = $inserts;
                }
            }

            $project->update([
                'timeline' => $timeline,
                'preview_status' => $style !== null ? 'pending' : null,
                'auto_edit_status' => 'done',
                'auto_edit_error' => null,
            ]);

            if ($style !== null) {
                RenderVideoPreviews::dispatch($project);
            }
        } catch (\Throwable $e) {
            Log::error('[AutoEdit] Auto edit failed', [
                'video_project_id' => $project->id,
                'message' => $e->getMessage(),
                'class' => $e::class,
            ]);

            $this->markFailed(Str::limit($e->getMessage(), 1000));
        } finally {
            if ($rawLocalPath && str_starts_with(realpath($rawLocalPath) ?: '', sys_get_temp_dir())) {
                @unlink($rawLocalPath);
            }

            if ($normalizedLocalPath && is_file($normalizedLocalPath)) {
                @unlink($normalizedLocalPath);
            }
        }
    }

    public function failed(\Throwable $exception): void
    {
        $this->markFailed(Str::limit($exception->getMessage(), 1000));
    }

    private function markFailed(string $error): void
    {
        $this->videoProject->update([
            'auto_edit_status' => 'failed',
            'auto_edit_error' => $error,
        ]);
    }

    private function localCopyOf(string $path): ?string
    {
        $disk = Storage::disk(config('filesystems.media_disk'));

        if (is_file($disk->path($path))) {
            return $disk->path($path);
        }

        $temp = tempnam(sys_get_temp_dir(), 'slidezz_recording_');

        if ($temp === false) {
            return null;
        }

        $stream = $disk->readStream($path);

        if ($stream === null) {
            unlink($temp);

            return null;
        }

        file_put_contents($temp, $stream);

        if (is_resource($stream)) {
            fclose($stream);
        }

        return $temp;
    }

    /**
     * @param  array{keep: list<array{start: float, end: float}>, zooms: list<array{start: float, end: float}>, captions: list<array{text: string, start: float, end: float, words: list<array{text: string, start: float, end: float, highlight: bool}>}>}  $plan
     * @return array{clips: list<array<string, mixed>>, audio: null, captions: array{enabled: bool, style: string, position: string, items: list<array<string, mixed>>}}
     */
    private function buildTimeline(VideoProject $project, array $plan, string $captionStyle): array
    {
        $src = $project->sourceRecordingUrl();

        if ($src === null) {
            throw new \RuntimeException('A gravação de origem não tem URL pública.');
        }

        $clips = $this->buildClips($plan['keep'], $plan['zooms'], $src);

        $captions = [
            'enabled' => true,
            'style' => $captionStyle,
            'position' => 'center',
            'items' => $plan['captions'],
        ];

        return [
            'clips' => $clips,
            'audio' => null,
            'captions' => $captions,
        ];
    }

    /**
     * @param  array{keep: list<array{start: float, end: float}>, zooms: list<array{start: float, end: float}>, captions: list<array{text: string, start: float, end: float, words: list<array{text: string, start: float, end: float, highlight: bool}>}>}  $plan
     * @param  array{ref: string, name: string, name_en: string, style: string, accent: string, caption_style: string, caption_position: string, format: string, audio: array{src: string, volume: float}|null, needs_matte: bool, custom: bool}  $style
     * @return array<string, mixed>
     */
    private function buildStyledTimeline(
        VideoProject $project,
        array $plan,
        array $style,
        string $localMediaPath,
        StylePlanner $stylePlanner,
        SpeakerMatte $matte,
    ): array {
        $src = $project->sourceRecordingUrl();

        if ($src === null) {
            throw new \RuntimeException('A gravação de origem não tem URL pública.');
        }

        $outputDuration = (float) array_sum(array_map(
            fn (array $range): float => $range['end'] - $range['start'],
            $plan['keep'],
        ));

        $clips = $this->buildClips($plan['keep'], $plan['zooms'], $src);
        $captions = [
            'enabled' => true,
            'style' => $style['caption_style'],
            'position' => $style['caption_position'],
            'items' => $plan['captions'],
        ];

        $beats = $stylePlanner->plan(
            $style['style'],
            $captions,
            $outputDuration,
            $project->autoEditLanguage() ?? 'pt',
        );

        $timeline = [
            'clips' => $clips,
            'audio' => $style['audio'] ?? null,
            'captions' => $captions,
            'style' => [
                'id' => $style['style'],
                'accent' => $style['accent'],
            ],
            'beats' => $beats,
        ];

        if ($style['needs_matte'] && $matte->isConfigured() && $outputDuration <= (float) config('services.matte.max_seconds', 180)) {
            try {
                $project->update(['auto_edit_status' => 'matting']);

                $localMatte = $matte->run($localMediaPath);
                $mattePath = $this->storeLocalFile($project, $localMatte, 'matte', 'webm');

                @unlink($localMatte);

                $project->update(['matte_path' => $mattePath]);

                $timeline['clips'] = array_map(function (array $clip) use ($project): array {
                    $clip['matteSrc'] = $project->matteUrl();

                    return $clip;
                }, $timeline['clips']);
            } catch (\Throwable $e) {
                Log::warning('[AutoEdit] Speaker matte failed; continuing without matte', [
                    'video_project_id' => $project->id,
                    'message' => $e->getMessage(),
                ]);
            }
        }

        return $timeline;
    }

    /**
     * @param  list<array{start: float, end: float}>  $keep
     * @param  list<array{start: float, end: float}>  $zooms
     * @return list<array<string, mixed>>
     */
    private function buildClips(array $keep, array $zooms, string $src): array
    {
        $keep = $this->sanitizeKeepRanges($keep);
        $keep = $this->applyMinMax($keep);

        $clips = [];
        foreach ($keep as $range) {
            $clips[] = [
                'id' => (string) Str::uuid(),
                'type' => 'video',
                'src' => $src,
                'duration' => round($range['end'] - $range['start'], 3),
                'trimStart' => round($range['start'], 3),
                'transition' => 'none',
                'text' => '',
                'textPosition' => 'center',
                'zoom' => false,
                'punchIn' => false,
                'muted' => false,
            ];
        }

        if ($zooms === []) {
            return $clips;
        }

        return $this->splitClipsForZooms($clips, $zooms);
    }

    /**
     * @param  list<array{start: float, end: float}>  $keep
     * @return list<array{start: float, end: float}>
     */
    private function sanitizeKeepRanges(array $keep): array
    {
        $valid = array_values(array_filter($keep, fn (array $range): bool => $range['end'] > $range['start']));
        usort($valid, fn ($a, $b): int => $a['start'] <=> $b['start']);

        return $valid;
    }

    /**
     * Splits long ranges and merges/drops short ones.
     *
     * @param  list<array{start: float, end: float}>  $keep
     * @return list<array{start: float, end: float}>
     */
    private function applyMinMax(array $keep): array
    {
        $max = (float) config('remotion.max_clip_seconds', 60);
        $min = 0.5;
        $result = [];

        foreach ($keep as $range) {
            $start = $range['start'];
            $end = $range['end'];
            $duration = $end - $start;

            if ($duration < $min) {
                $previous = end($result);
                if ($previous !== false && $max >= $previous['end'] - $previous['start'] + $duration) {
                    $result[array_key_last($result)]['end'] = $end;
                }

                continue;
            }

            while ($start < $end) {
                $chunkDuration = min($max, $end - $start);
                $result[] = ['start' => $start, 'end' => $start + $chunkDuration];
                $start += $chunkDuration;
            }
        }

        return $result;
    }

    /**
     * @param  list<array<string, mixed>>  $clips
     * @param  list<array{start: float, end: float}>  $zooms  Output-time zooms.
     * @return list<array<string, mixed>>
     */
    private function splitClipsForZooms(array $clips, array $zooms): array
    {
        $outputTime = 0.0;
        $splitted = [];

        foreach ($clips as $clip) {
            $clipStart = $outputTime;
            $clipEnd = $clipStart + $clip['duration'];
            $pieces = [];
            $cursor = $clipStart;

            foreach ($zooms as $zoom) {
                // No piece may end up shorter than the minimum clip, so a zoom that
                // starts or ends close to a cut snaps to it.
                $intersectStart = max($cursor, $zoom['start']);
                $intersectEnd = min($clipEnd, $zoom['end']);

                if ($intersectStart - $cursor < 0.5) {
                    $intersectStart = $cursor;
                }

                if ($clipEnd - $intersectEnd < 0.5) {
                    $intersectEnd = $clipEnd;
                }

                if ($zoom['end'] <= $cursor || $zoom['start'] >= $clipEnd || $intersectEnd - $intersectStart < 0.5) {
                    continue;
                }

                if ($intersectStart > $cursor) {
                    $pieces[] = [
                        'start' => $cursor,
                        'end' => $intersectStart,
                        'punchIn' => false,
                    ];
                }

                $pieces[] = [
                    'start' => $intersectStart,
                    'end' => $intersectEnd,
                    'punchIn' => true,
                ];
                $cursor = $intersectEnd;
            }

            if ($cursor < $clipEnd) {
                $pieces[] = [
                    'start' => $cursor,
                    'end' => $clipEnd,
                    'punchIn' => false,
                ];
            }

            foreach ($pieces as $piece) {
                $duration = round($piece['end'] - $piece['start'], 3);
                $trimStart = round($clip['trimStart'] + ($piece['start'] - $clipStart), 3);
                $splitted[] = [
                    'id' => (string) Str::uuid(),
                    'type' => 'video',
                    'src' => $clip['src'],
                    'duration' => $duration,
                    'trimStart' => $trimStart,
                    'transition' => 'none',
                    'text' => '',
                    'textPosition' => 'center',
                    'zoom' => false,
                    'punchIn' => $piece['punchIn'],
                    'muted' => false,
                ];
            }

            $outputTime = $clipEnd;
        }

        return $splitted;
    }

    private function storeLocalFile(VideoProject $project, string $localPath, string $label, string $extension): string
    {
        $disk = Storage::disk(config('filesystems.media_disk'));
        $path = $project->storageDirectory().'/'.$label.'-'.Str::uuid().'.'.$extension;
        $stream = fopen($localPath, 'r');

        if ($stream === false) {
            throw new \RuntimeException('Could not read the local file for storage.');
        }

        $disk->put($path, $stream, 'public');

        if (is_resource($stream)) {
            fclose($stream);
        }

        return $path;
    }
}
