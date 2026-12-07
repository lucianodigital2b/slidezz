<?php

namespace Tests\Feature;

use App\Enums\ScheduleStatus;
use App\Models\Schedule;
use App\Models\SlideProject;
use App\Models\SocialAccount;
use App\Models\User;
use App\Models\Workspace;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class SlideProjectFacebookPublishTest extends TestCase
{
    use RefreshDatabase;

    /**
     * @return array{0: User, 1: Workspace, 2: SlideProject}
     */
    private function setUpProject(bool $facebookEnabled): array
    {
        $user = User::factory()->canPost()->create();
        config(['services.facebook.feature_user_ids' => $facebookEnabled ? (string) $user->id : '']);

        $workspace = Workspace::factory()->create(['owner_id' => $user->id]);
        $project = SlideProject::create([
            'workspace_id' => $workspace->id,
            'title' => 'Page post',
            'format' => 'post',
            'slides' => [],
        ]);

        return [$user, $workspace, $project];
    }

    public function test_publish_to_facebook_is_blocked_without_the_feature_flag(): void
    {
        [$user, , $project] = $this->setUpProject(facebookEnabled: false);

        $this->actingAs($user)
            ->postJson("/slideshow-editor/{$project->id}/publish/facebook")
            ->assertForbidden();
    }

    public function test_listed_user_schedules_a_single_photo_on_their_page(): void
    {
        Storage::fake('public');
        [$user, $workspace, $project] = $this->setUpProject(facebookEnabled: true);

        $page = SocialAccount::factory()->create([
            'workspace_id' => $workspace->id,
            'provider' => 'facebook',
            'handle' => 'Mugiwara Toys',
        ]);

        $this->actingAs($user)
            ->post("/slideshow-editor/{$project->id}/publish/facebook", [
                'social_account_id' => $page->id,
                'caption' => 'New drop',
                'publish_at' => now()->addDay()->toIso8601String(),
                'images' => [UploadedFile::fake()->image('slide-1.jpg')],
            ], ['Accept' => 'application/json'])
            ->assertOk()
            ->assertJson(['message' => 'Post scheduled successfully.']);

        $schedule = Schedule::with('contentProject')->sole();
        $this->assertSame($page->id, $schedule->social_account_id);
        $this->assertSame(ScheduleStatus::Pending, $schedule->status);
        $this->assertSame('image', $schedule->contentProject->type);
        $this->assertSame('New drop', $schedule->contentProject->script_data['caption']);
    }

    public function test_an_instagram_account_cannot_be_used_on_the_facebook_route(): void
    {
        Storage::fake('public');
        [$user, $workspace, $project] = $this->setUpProject(facebookEnabled: true);

        $instagram = SocialAccount::factory()->create([
            'workspace_id' => $workspace->id,
            'provider' => 'instagram',
        ]);

        $this->actingAs($user)
            ->post("/slideshow-editor/{$project->id}/publish/facebook", [
                'social_account_id' => $instagram->id,
                'publish_at' => now()->addDay()->toIso8601String(),
                'images' => [UploadedFile::fake()->image('slide-1.jpg')],
            ], ['Accept' => 'application/json'])
            ->assertNotFound();
    }

    public function test_editor_lists_pages_only_for_facebook_users(): void
    {
        [$user, $workspace, $project] = $this->setUpProject(facebookEnabled: true);
        SocialAccount::factory()->create(['workspace_id' => $workspace->id, 'provider' => 'facebook']);

        $this->actingAs($user)
            ->get("/slideshow-editor/{$project->id}")
            ->assertInertia(fn ($page) => $page->has('facebookAccounts', 1));

        config(['services.facebook.feature_user_ids' => '']);

        $this->actingAs($user)
            ->get("/slideshow-editor/{$project->id}")
            ->assertInertia(fn ($page) => $page->has('facebookAccounts', 0));
    }
}
