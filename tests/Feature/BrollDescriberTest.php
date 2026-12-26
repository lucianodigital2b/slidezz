<?php

namespace Tests\Feature;

use App\Services\Broll\BrollDescriber;
use App\Services\Video\FrameSampler;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class BrollDescriberTest extends TestCase
{
    public function test_parses_think_code_fences_and_clamps_values(): void
    {
        config(['services.groq.api_key' => 'test-key']);

        $jpg = tempnam(sys_get_temp_dir(), 'broll_frame_').'.jpg';
        file_put_contents($jpg, 'fake-jpg-content');

        $this->mock(FrameSampler::class, function ($mock) use ($jpg): void {
            $mock->shouldReceive('contactSheets')
                ->once()
                ->andReturn([
                    'dir' => sys_get_temp_dir(),
                    'sheets' => [$jpg],
                    'times' => [1.0],
                ]);

            $mock->shouldReceive('cleanup')->once();
        });

        Http::fake([
            'api.groq.com/openai/v1/chat/completions' => Http::response([
                'choices' => [
                    [
                        'message' => [
                            'content' => "<think>deve escolher a melhor pasta</think>\n```json\n{\"description\":\"A man parks his bicycle beside a sunny Lisbon tram.\",\"tags\":[\"Man\",\"BICYCLE\",\"Lisbon\"],\"quality\":15,\"best_start\":99,\"folder\":\"unknown_folder\"}\n```",
                        ],
                    ],
                ],
            ]),
        ]);

        $result = app(BrollDescriber::class)->describe($jpg, 5.0, ['custom_folder'], 'meu-clipe.mp4');

        $this->assertSame('A man parks his bicycle beside a sunny Lisbon tram.', $result['description']);
        $this->assertSame(['man', 'bicycle', 'lisbon'], $result['tags']);
        $this->assertSame(10, $result['quality']);
        $this->assertSame(4.0, $result['best_start']);
        $this->assertSame('other', $result['folder']);

        @unlink($jpg);
    }
}
