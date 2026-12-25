<?php

namespace Database\Factories;

use App\Models\VideoTemplate;
use App\Models\Workspace;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<VideoTemplate>
 */
class VideoTemplateFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'workspace_id' => Workspace::factory(),
            'name' => $this->faker->words(2, true),
            'style' => 'backdrop',
            'settings' => [
                'accent' => '#C6FF3D',
                'caption_style' => 'bold',
                'caption_position' => 'bottom',
                'format' => 'stories',
                'audio' => null,
            ],
        ];
    }
}
