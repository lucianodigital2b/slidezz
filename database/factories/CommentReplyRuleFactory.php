<?php

namespace Database\Factories;

use App\Models\CommentReplyRule;
use App\Models\SocialAccount;
use App\Models\Workspace;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<CommentReplyRule>
 */
class CommentReplyRuleFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'workspace_id' => Workspace::factory(),
            'social_account_id' => SocialAccount::factory()->state(['provider' => 'instagram']),
            'name' => $this->faker->words(2, true),
            'platform_post_id' => null,
            'keywords' => ['link'],
            'dm_message' => 'Aqui está o link: https://example.com',
            'public_reply' => null,
            'status' => 'active',
        ];
    }

    public function paused(): static
    {
        return $this->state(fn (): array => ['status' => 'paused']);
    }
}
