<?php

namespace Tests\Unit;

use App\Services\AI\CarouselGenerationService;
use App\Services\AI\SeedreamImageGenerator;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class SeedreamImageGeneratorTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();

        config([
            'services.apimart.api_key' => 'apimart-key',
            'services.fal.key' => 'fal-key',
            'services.carousel_image.seedream_providers' => 'apimart,fal',
            'services.carousel_image.seedream_poll_seconds' => 0,
        ]);
    }

    public function test_apimart_task_is_polled_and_returned_as_a_resized_jpeg(): void
    {
        Http::fake([
            'api.apimart.ai/v1/images/generations' => Http::response(['code' => 200, 'data' => [['status' => 'submitted', 'task_id' => 'task_1']]]),
            'api.apimart.ai/v1/tasks/task_1' => Http::sequence()
                ->push(['code' => 200, 'data' => ['status' => 'processing']])
                ->push(['code' => 200, 'data' => ['status' => 'completed', 'result' => ['images' => [['url' => ['https://upload.apimart.ai/f/image/x.png']]]]]]),
            'upload.apimart.ai/*' => Http::response($this->png(2000, 2666)),
        ]);

        $dataUri = (new SeedreamImageGenerator)->generate(str_repeat('a', 1500), '4:5');

        $this->assertStringStartsWith('data:image/jpeg;base64,', $dataUri);
        $size = getimagesizefromstring(base64_decode(substr($dataUri, 23)));
        $this->assertSame(1080, $size[0]);

        Http::assertSent(fn (Request $r) => str_ends_with($r->url(), '/v1/images/generations')
            && $r['model'] === 'seedream-4.0'
            && $r['size'] === '3:4'
            && mb_strlen($r['prompt']) === 1000);
        Http::assertNotSent(fn (Request $r) => str_contains($r->url(), 'fal.run'));
    }

    public function test_falls_back_to_fal_when_apimart_fails(): void
    {
        Http::fake([
            'api.apimart.ai/*' => Http::response(['error' => 'insufficient balance'], 402),
            'fal.run/*' => Http::response(['images' => [['url' => 'https://v3.fal.media/files/x.png']]]),
            'v3.fal.media/*' => Http::response($this->png(1080, 1920)),
        ]);

        $dataUri = (new SeedreamImageGenerator)->generate('a red bicycle', '9:16');

        $this->assertStringStartsWith('data:image/jpeg;base64,', $dataUri);
        Http::assertSent(fn (Request $r) => str_contains($r->url(), 'fal.run/fal-ai/bytedance/seedream/v4/text-to-image')
            && $r['image_size'] === ['width' => 1080, 'height' => 1920]
            && $r->hasHeader('Authorization', 'Key fal-key'));
    }

    public function test_throws_when_every_provider_fails(): void
    {
        Http::fake([
            'api.apimart.ai/*' => Http::response([], 500),
            'fal.run/*' => Http::response(['detail' => 'User is locked'], 403),
        ]);

        $this->expectException(\RuntimeException::class);
        $this->expectExceptionMessageMatches('/apimart: .*\| fal: .*locked/');

        (new SeedreamImageGenerator)->generate('a red bicycle');
    }

    public function test_skips_providers_without_a_key(): void
    {
        config(['services.apimart.api_key' => null]);

        Http::fake([
            'fal.run/*' => Http::response(['images' => [['url' => 'https://v3.fal.media/files/x.png']]]),
            'v3.fal.media/*' => Http::response($this->png(1080, 1080)),
        ]);

        (new SeedreamImageGenerator)->generate('a red bicycle', '1:1');

        Http::assertNotSent(fn (Request $r) => str_contains($r->url(), 'apimart'));
    }

    public function test_platform_image_uses_seedream_when_it_is_the_driver(): void
    {
        config(['services.carousel_image.driver' => 'seedream']);

        $this->mock(SeedreamImageGenerator::class)
            ->shouldReceive('generate')->once()->with('a cat', '9:16')->andReturn('data:image/jpeg;base64,X');

        $this->assertSame('data:image/jpeg;base64,X', (new CarouselGenerationService)->generatePlatformImage('a cat', '9:16'));
    }

    private function png(int $width, int $height): string
    {
        $image = imagecreatetruecolor($width, $height);
        ob_start();
        imagepng($image);

        return (string) ob_get_clean();
    }
}
