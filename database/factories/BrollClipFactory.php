<?php

namespace Database\Factories;

use App\Models\BrollClip;
use App\Models\Workspace;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/**
 * @extends Factory<BrollClip>
 */
class BrollClipFactory extends Factory
{
    protected $model = BrollClip::class;

    public function definition(): array
    {
        $workspace = Workspace::factory()->create();

        return [
            'workspace_id' => $workspace->id,
            'disk' => config('filesystems.media_disk', 'public'),
            'path' => sprintf('broll/%d/%s.mp4', $workspace->id, Str::uuid()),
            'thumb_path' => sprintf('broll/%d/%s.jpg', $workspace->id, Str::uuid()),
            'original_name' => 'clip-'.Str::random(6).'.mp4',
            'checksum' => Str::random(64),
            'bytes' => 1024 * 1024,
            'width' => 1080,
            'height' => 1920,
            'orientation' => 'portrait',
            'duration' => 6.0,
            'status' => 'ready',
            'error' => null,
            'folder' => 'travel',
            'folder_locked' => false,
            'description' => 'A busy street in Lisbon on a sunny afternoon.',
            'tags' => ['travel', 'city', 'street'],
            'quality' => 8,
            'best_start' => 0.0,
            'used_count' => 0,
            'last_used_at' => null,
        ];
    }

    public function pending(): static
    {
        return $this->state(fn (array $attributes): array => [
            'status' => 'pending',
            'folder' => null,
            'description' => null,
            'tags' => null,
            'quality' => null,
            'thumb_path' => null,
        ]);
    }

    public function talkingHead(): static
    {
        return $this->state(fn (array $attributes): array => [
            'folder' => 'talking_head',
        ]);
    }
}
