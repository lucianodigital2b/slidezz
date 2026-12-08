<?php

namespace App\Services\AI;

use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

/**
 * Generates platform-billed slide images with ByteDance Seedream 4.0.
 *
 * Tries each configured provider in order (default: APIMart, then fal) and
 * returns the first image as a JPEG data URI. APIMart is a reseller well below
 * the official price, so fal (official price) sits behind it as the fallback.
 * Everything runs inside one time budget so a web request never outlives the
 * server's execution limit.
 */
class SeedreamImageGenerator
{
    /** APIMart only takes aspect-ratio strings; 4:5 has no exact match. */
    private const APIMART_SIZES = [
        '1:1' => '1:1',
        '4:5' => '3:4',
        '3:4' => '3:4',
        '9:16' => '9:16',
        '16:9' => '16:9',
    ];

    /** fal takes explicit pixels; total must be at least 960x960. */
    private const FAL_SIZES = [
        '1:1' => [1080, 1080],
        '4:5' => [1080, 1350],
        '3:4' => [1080, 1440],
        '9:16' => [1080, 1920],
        '16:9' => [1920, 1080],
    ];

    /** Longest side of the returned image; slides render at 1080 px wide. */
    private const MAX_WIDTH = 1080;

    public function generate(string $prompt, string $aspectRatio = '4:5'): string
    {
        $providers = $this->availableProviders();

        if ($providers === []) {
            throw new \RuntimeException('Seedream: no image provider configured (APIMART_API_KEY / FAL_KEY)');
        }

        $deadline = microtime(true) + (float) config('services.carousel_image.seedream_budget_seconds', 50);
        $errors = [];

        foreach ($providers as $index => $provider) {
            $isLast = $index === array_key_last($providers);
            // Leave room for the fallback provider unless this is the last one.
            $reserve = $isLast ? 0.0 : (float) config('services.carousel_image.seedream_fallback_reserve_seconds', 20);
            $until = $deadline - $reserve;

            if ($until - microtime(true) < 5) {
                continue;
            }

            try {
                $url = match ($provider) {
                    'apimart' => $this->viaApimart($prompt, $aspectRatio, $until),
                    'fal' => $this->viaFal($prompt, $aspectRatio, $until),
                };

                return $this->toJpegDataUri($url, $deadline);
            } catch (\Throwable $e) {
                $errors[] = "{$provider}: {$e->getMessage()}";
                Log::warning('[Seedream] provider failed', ['provider' => $provider, 'message' => $e->getMessage()]);
            }
        }

        throw new \RuntimeException('Seedream image generation failed: '.implode(' | ', $errors ?: ['out of time']));
    }

    /**
     * @return list<string>
     */
    private function availableProviders(): array
    {
        $order = array_filter(array_map('trim', explode(',', (string) config('services.carousel_image.seedream_providers', 'apimart,fal'))));

        return array_values(array_filter($order, fn (string $p) => match ($p) {
            'apimart' => filled(config('services.apimart.api_key')),
            'fal' => filled(config('services.fal.key')),
            default => false,
        }));
    }

    private function viaApimart(string $prompt, string $aspectRatio, float $until): string
    {
        $client = Http::baseUrl('https://api.apimart.ai')
            ->withToken((string) config('services.apimart.api_key'))
            ->acceptJson();

        $submit = $client->timeout($this->secondsLeft($until))->post('/v1/images/generations', [
            'model' => config('services.apimart.seedream_model', 'seedream-4.0'),
            // APIMart caps Seedream prompts at 1000 characters.
            'prompt' => mb_substr($prompt, 0, 1000),
            'size' => self::APIMART_SIZES[$aspectRatio] ?? '3:4',
            'resolution' => '2K',
            'n' => 1,
            'watermark' => false,
        ]);

        if ($submit->failed()) {
            throw new \RuntimeException('submit HTTP '.$submit->status().': '.mb_substr($submit->body(), 0, 300));
        }

        $taskId = $submit->json('data.0.task_id') ?? $submit->json('data.task_id');

        if (! $taskId) {
            throw new \RuntimeException('no task_id: '.mb_substr($submit->body(), 0, 300));
        }

        while (microtime(true) < $until) {
            usleep((int) ((float) config('services.carousel_image.seedream_poll_seconds', 2) * 1_000_000));

            $poll = $client->timeout(max(1, min(10, $this->secondsLeft($until))))->get("/v1/tasks/{$taskId}");

            if ($poll->failed()) {
                continue;
            }

            $status = $poll->json('data.status');

            if ($status === 'completed') {
                $url = $poll->json('data.result.images.0.url');
                $url = is_array($url) ? ($url[0] ?? null) : $url;

                if (! is_string($url) || $url === '') {
                    throw new \RuntimeException('completed without image url');
                }

                return $url;
            }

            if (in_array($status, ['failed', 'cancelled'], true)) {
                throw new \RuntimeException("task {$status}: ".mb_substr(json_encode($poll->json('data')), 0, 300));
            }
        }

        throw new \RuntimeException("task {$taskId} timed out");
    }

    private function viaFal(string $prompt, string $aspectRatio, float $until): string
    {
        [$width, $height] = self::FAL_SIZES[$aspectRatio] ?? self::FAL_SIZES['4:5'];
        $endpoint = config('services.fal.seedream_endpoint', 'fal-ai/bytedance/seedream/v4/text-to-image');

        $response = Http::withHeaders(['Authorization' => 'Key '.config('services.fal.key')])
            ->acceptJson()
            ->timeout($this->secondsLeft($until))
            ->post("https://fal.run/{$endpoint}", [
                'prompt' => $prompt,
                'image_size' => ['width' => $width, 'height' => $height],
                'num_images' => 1,
                'enable_safety_checker' => true,
            ]);

        if ($response->failed()) {
            throw new \RuntimeException('HTTP '.$response->status().': '.mb_substr($response->body(), 0, 300));
        }

        $url = $response->json('images.0.url');

        if (! is_string($url) || $url === '') {
            throw new \RuntimeException('no image url in response');
        }

        return $url;
    }

    /**
     * Download (or decode) the image and re-encode it as a JPEG no wider than
     * the slide, so the data URI sent back to the editor stays small.
     */
    private function toJpegDataUri(string $url, float $deadline): string
    {
        if (str_starts_with($url, 'data:')) {
            $binary = base64_decode(substr($url, (int) strpos($url, ',') + 1), true);
        } else {
            $download = Http::timeout(max(5, $this->secondsLeft($deadline)))->get($url);

            if ($download->failed()) {
                throw new \RuntimeException('could not download image: HTTP '.$download->status());
            }

            $binary = $download->body();
        }

        if (! is_string($binary) || $binary === '') {
            throw new \RuntimeException('empty image');
        }

        $image = @imagecreatefromstring($binary);

        if ($image === false) {
            throw new \RuntimeException('could not decode image');
        }

        $width = imagesx($image);

        if ($width > self::MAX_WIDTH) {
            $scaled = imagescale($image, self::MAX_WIDTH, -1, IMG_BICUBIC);
            imagedestroy($image);
            $image = $scaled;
        }

        ob_start();
        imagejpeg($image, null, 88);
        $jpeg = (string) ob_get_clean();
        imagedestroy($image);

        return 'data:image/jpeg;base64,'.base64_encode($jpeg);
    }

    private function secondsLeft(float $until): int
    {
        return max(1, (int) floor($until - microtime(true)));
    }
}
