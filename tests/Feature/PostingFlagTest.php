<?php

namespace Tests\Feature;

use App\Models\ContentProject;
use App\Models\User;
use App\Models\Workspace;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class PostingFlagTest extends TestCase
{
    use RefreshDatabase;

    public function test_new_users_can_post_to_instagram_but_not_tiktok(): void
    {
        $user = User::factory()->create()->fresh();

        $this->assertTrue($user->canPost());
        $this->assertTrue($user->canUseInstagram());
        $this->assertFalse($user->canUseTikTok());
        $this->assertFalse($user->canUseFacebook());
    }

    public function test_user_without_flag_can_open_schedule(): void
    {
        $user = User::factory()->create();

        $this->actingAs($user)
            ->get('/schedule')
            ->assertOk();
    }

    public function test_user_without_flag_is_redirected_from_automations(): void
    {
        $user = User::factory()->create();

        $this->actingAs($user)
            ->get('/automations')
            ->assertRedirect('/dashboard');
    }

    public function test_user_without_flag_cannot_connect_tiktok(): void
    {
        $user = User::factory()->create();

        $this->actingAs($user)
            ->get('/social-accounts/tiktok/connect')
            ->assertForbidden();
    }

    public function test_user_without_flag_cannot_send_tiktok_draft(): void
    {
        $user = User::factory()->create();
        $workspace = Workspace::factory()->create(['owner_id' => $user->id]);
        $project = ContentProject::factory()->create(['workspace_id' => $workspace->id]);

        $this->actingAs($user)
            ->postJson("/tiktok/{$project->id}/draft")
            ->assertForbidden()
            ->assertJson(['error' => 'posting_disabled']);
    }

    public function test_user_without_flag_can_use_posts_api(): void
    {
        Sanctum::actingAs(User::factory()->create());

        $this->getJson('/api/posts')->assertOk();
    }

    public function test_user_with_flag_can_use_posts_api(): void
    {
        Sanctum::actingAs(User::factory()->canPost()->create());

        $this->getJson('/api/posts')->assertOk();
    }

    public function test_instagram_insights_scope_only_for_allowlisted_users(): void
    {
        $user = User::factory()->create();
        config()->set('services.instagram.feature_user_ids', '');

        $this->assertTrue($user->canUseInstagram());
        $this->assertFalse($user->canUseInstagramInsights());

        config()->set('services.instagram.feature_user_ids', (string) $user->id);

        $this->assertTrue($user->canUseInstagramInsights());
    }

    public function test_flag_is_shared_with_inertia(): void
    {
        $user = User::factory()->create();

        $this->actingAs($user)
            ->get('/dashboard')
            ->assertInertia(fn ($page) => $page
                ->where('canPost', true)
                ->where('igEnabled', true)
                ->where('tiktokEnabled', false));
    }
}
