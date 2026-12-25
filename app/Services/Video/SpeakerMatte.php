<?php

namespace App\Services\Video;

use Illuminate\Support\Facades\Process;
use Illuminate\Support\Str;
use RuntimeException;

/**
 * Runs the Python speaker-matte model to produce a transparent WebM of the
 * speaker, which the backdrop style layers behind captions.
 */
class SpeakerMatte
{
    public function isConfigured(): bool
    {
        return filled(config('services.matte.python')) && filled(config('services.matte.model'));
    }

    public function run(string $inputPath): string
    {
        if (! $this->isConfigured()) {
            throw new RuntimeException('Speaker matte is not configured.');
        }

        $outputPath = sys_get_temp_dir().'/slidezz_matte_'.Str::uuid().'.webm';

        $command = [
            config('services.matte.python'),
            resource_path('python/matte.py'),
            config('services.matte.model'),
            $inputPath,
            $outputPath,
        ];

        $result = Process::path(base_path())
            ->timeout((int) config('services.matte.timeout', 1500))
            ->run($command);

        if ($result->failed() || ! is_file($outputPath)) {
            @unlink($outputPath);

            $details = Str::limit(trim($result->errorOutput()) ?: trim($result->output()), 1000);

            throw new RuntimeException('Speaker matte failed: '.$details);
        }

        return $outputPath;
    }
}
