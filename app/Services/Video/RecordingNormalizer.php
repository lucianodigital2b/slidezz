<?php

namespace App\Services\Video;

use Illuminate\Support\Facades\Process;
use Illuminate\Support\Str;
use RuntimeException;

/**
 * Converts raw iPhone HEVC/VFR recordings into a sane constant-framerate
 * H.264 + AAC mp4 for Remotion and the speaker-matte script.
 */
class RecordingNormalizer
{
    /**
     * @param  bool  $broll  A cutaway: no sound, and a smaller file since a library holds hundreds.
     */
    public function normalize(string $localPath, bool $broll = false): string
    {
        $ffmpeg = config('services.ffmpeg.binary', 'ffmpeg');

        // Fits 1080x1920 (or 1920x1080) without upscaling. `iw`/`ih` are read after
        // ffmpeg applies the phone's rotation, which the stream's own size ignores.
        $filter = "scale=w='min(iw,if(gte(ih,iw),1080,1920))':h='min(ih,if(gte(ih,iw),1920,1080))'"
            .':force_original_aspect_ratio=decrease:force_divisible_by=2';

        if ($this->isHdr($localPath)) {
            // iPhones record HDR by default, which looks washed out once cut to 8 bits.
            $filter .= ',zscale=t=linear:npl=203,format=gbrpf32le,zscale=p=bt709,tonemap=mobius:param=0.5:desat=0'
                .',zscale=t=bt709:m=bt709:r=tv,format=yuv420p';
        }

        $outputPath = sys_get_temp_dir().'/slidezz_normalized_'.Str::uuid().'.mp4';

        $command = [
            $ffmpeg,
            '-y',
            '-i',
            $localPath,
            '-map',
            '0:v:0',
            ...($broll ? ['-an'] : ['-map', '0:a:0?']),
            '-vf',
            $filter,
            '-r',
            '30',
            '-fps_mode',
            'cfr',
            '-c:v',
            'libx264',
            '-preset',
            'veryfast',
            '-crf',
            $broll ? '23' : '19',
            '-threads',
            '2',
            '-pix_fmt',
            'yuv420p',
            ...($broll ? [] : ['-c:a', 'aac', '-b:a', '128k']),
            '-movflags',
            '+faststart',
            $outputPath,
        ];

        $result = Process::path(base_path())
            ->timeout((int) config('services.remotion.timeout', 1500))
            ->run($command);

        if ($result->failed() || ! is_file($outputPath)) {
            @unlink($outputPath);

            $details = Str::limit(trim($result->errorOutput()) ?: trim($result->output()), 1000);

            throw new RuntimeException('Could not normalize the recording: '.$details);
        }

        return $outputPath;
    }

    private function isHdr(string $localPath): bool
    {
        $transfer = Process::timeout(30)->run([
            str_replace('ffmpeg', 'ffprobe', (string) config('services.ffmpeg.binary', 'ffmpeg')),
            '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=color_transfer', '-of', 'csv=p=0', $localPath,
        ])->output();

        return Str::contains($transfer, ['arib-std-b67', 'smpte2084']);
    }
}
