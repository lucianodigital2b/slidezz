<?php

namespace Tests\Feature\Api;

use App\Enums\ScheduleStatus;
use App\Models\ContentProject;
use App\Models\Schedule;
use App\Models\SocialAccount;
use App\Models\User;
use App\Models\Workspace;
use App\Services\Posts\PostService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Process;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class PostApiTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        config(['filesystems.media_disk' => 'public']);
        Storage::fake('public');
    }

    public function test_requires_a_token(): void
    {
        $this->getJson('/api/posts')->assertUnauthorized();
    }

    public function test_lists_only_own_social_accounts(): void
    {
        [$user, $account] = $this->accountFor('tiktok');
        SocialAccount::factory()->create();

        Sanctum::actingAs($user);

        $this->getJson('/api/social-accounts')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $account->id);
    }

    public function test_store_uploads_images_and_schedules_a_tiktok_carousel(): void
    {
        [$user, $account] = $this->accountFor('tiktok');
        Sanctum::actingAs($user);

        $response = $this->post('/api/posts', [
            'social_account_id' => $account->id,
            'publish_at' => now()->addDay()->toISOString(),
            'caption' => 'Rotina de cachos',
            'images' => [UploadedFile::fake()->image('a.jpg'), UploadedFile::fake()->image('b.jpg')],
        ], ['Accept' => 'application/json']);

        $response->assertCreated()->assertJsonPath('data.status', 'pending');

        $project = ContentProject::firstOrFail();
        $this->assertSame('carousel', $project->type);
        $this->assertSame('Rotina de cachos', $project->script_data['caption']);
        $this->assertCount(2, $project->script_data['slides']);
        Storage::disk('public')->assertExists($project->script_data['slides'][0]['path']);
    }

    public function test_store_converts_an_offset_publish_at_to_utc(): void
    {
        [$user, $account] = $this->accountFor('tiktok');
        Sanctum::actingAs($user);

        $local = now()->addDay()->startOfHour()->setTimezone('America/Sao_Paulo');

        $this->post('/api/posts', [
            'social_account_id' => $account->id,
            'publish_at' => $local->format('Y-m-d\TH:i:sP'),
            'images' => [UploadedFile::fake()->image('a.jpg')],
        ], ['Accept' => 'application/json'])->assertCreated();

        $this->assertSame(
            $local->copy()->utc()->format('Y-m-d H:i:s'),
            Schedule::firstOrFail()->getRawOriginal('publish_at'),
        );
    }

    public function test_store_single_instagram_image_becomes_an_image_post(): void
    {
        [$user, $account] = $this->accountFor('instagram');
        Sanctum::actingAs($user);

        $this->post('/api/posts', [
            'social_account_id' => $account->id,
            'publish_at' => now()->addDay()->toISOString(),
            'images' => [UploadedFile::fake()->image('a.jpg')],
        ], ['Accept' => 'application/json'])->assertCreated();

        $project = ContentProject::firstOrFail();
        $this->assertSame('image', $project->type);
        $this->assertNotEmpty($project->script_data['image_url']);
    }

    public function test_store_rejects_account_from_other_user(): void
    {
        [$user] = $this->accountFor('tiktok');
        $other = SocialAccount::factory()->create();
        Sanctum::actingAs($user);

        $this->post('/api/posts', [
            'social_account_id' => $other->id,
            'publish_at' => now()->addDay()->toISOString(),
            'images' => [UploadedFile::fake()->image('a.jpg')],
        ], ['Accept' => 'application/json'])->assertNotFound();

        $this->assertSame(0, Schedule::count());
    }

    public function test_store_uploads_a_video_and_schedules_an_instagram_reel(): void
    {
        [$user, $account] = $this->accountFor('instagram');
        Sanctum::actingAs($user);
        $this->fakeProbe(15.5);

        $this->post('/api/posts', [
            'social_account_id' => $account->id,
            'publish_at' => '2030-01-10T18:00:00-03:00',
            'caption' => 'comenta CASAMENTO',
            'video' => UploadedFile::fake()->create('reel.mp4', 2000, 'video/mp4'),
        ], ['Accept' => 'application/json'])
            ->assertCreated()
            ->assertJsonPath('data.status', 'pending')
            ->assertJsonPath('data.type', 'video')
            ->assertJsonPath('data.caption', 'comenta CASAMENTO')
            ->assertJsonPath('data.publish_at', '2030-01-10T21:00:00.000000Z');

        $project = ContentProject::firstOrFail();
        $this->assertSame('video', $project->type);
        $this->assertSame('ready', $project->status);
        $this->assertStringEndsWith('/video.mp4', $project->script_data['video_path']);
        $this->assertStringEndsWith($project->script_data['video_path'], $project->video_url);
        Storage::disk('public')->assertExists($project->script_data['video_path']);
    }

    public function test_store_downloads_a_video_url(): void
    {
        [$user, $account] = $this->accountFor('facebook');
        Sanctum::actingAs($user);
        $this->fakeProbe(30);
        $this->fakePublicDns();
        Http::fake(['https://cdn.example.com/reel.mp4' => Http::response(str_repeat('x', 4096), 200, ['Content-Type' => 'video/mp4'])]);

        $this->postJson('/api/posts', [
            'social_account_id' => $account->id,
            'publish_at' => now()->addDay()->toISOString(),
            'video_url' => 'https://cdn.example.com/reel.mp4',
        ])->assertCreated()->assertJsonPath('data.type', 'video');

        $project = ContentProject::firstOrFail();
        Storage::disk('public')->assertExists($project->script_data['video_path']);
        $this->assertSame(4096, Storage::disk('public')->size($project->script_data['video_path']));
    }

    public function test_store_rejects_images_and_video_together(): void
    {
        [$user, $account] = $this->accountFor('instagram');
        Sanctum::actingAs($user);
        $this->fakeProbe(15);

        $this->post('/api/posts', [
            'social_account_id' => $account->id,
            'publish_at' => now()->addDay()->toISOString(),
            'images' => [UploadedFile::fake()->image('a.jpg')],
            'video' => UploadedFile::fake()->create('reel.mp4', 2000, 'video/mp4'),
        ], ['Accept' => 'application/json'])->assertUnprocessable()->assertJsonValidationErrors('video');

        $this->assertSame(0, Schedule::count());
    }

    public function test_store_requires_images_or_a_video(): void
    {
        [$user, $account] = $this->accountFor('instagram');
        Sanctum::actingAs($user);

        $this->postJson('/api/posts', [
            'social_account_id' => $account->id,
            'publish_at' => now()->addDay()->toISOString(),
        ])->assertUnprocessable()->assertJsonValidationErrors(['images', 'video', 'video_url']);
    }

    public function test_store_rejects_a_video_over_300_mb(): void
    {
        [$user, $account] = $this->accountFor('instagram');
        Sanctum::actingAs($user);
        $this->fakeProbe(15);

        $this->post('/api/posts', [
            'social_account_id' => $account->id,
            'publish_at' => now()->addDay()->toISOString(),
            'video' => UploadedFile::fake()->create('reel.mp4', 307201, 'video/mp4'),
        ], ['Accept' => 'application/json'])->assertUnprocessable()->assertJsonValidationErrors('video');
    }

    public function test_store_rejects_a_file_that_is_not_a_video_or_too_short(): void
    {
        [$user, $account] = $this->accountFor('instagram');
        Sanctum::actingAs($user);

        Process::fake(['*' => Process::result('{"streams":[{"codec_type":"audio"}],"format":{"duration":"20"}}')]);
        $this->post('/api/posts', [
            'social_account_id' => $account->id,
            'publish_at' => now()->addDay()->toISOString(),
            'video' => UploadedFile::fake()->create('reel.mp4', 2000, 'video/mp4'),
        ], ['Accept' => 'application/json'])->assertUnprocessable()->assertJsonValidationErrors('video');

        $this->fakeProbe(1.2);
        $this->post('/api/posts', [
            'social_account_id' => $account->id,
            'publish_at' => now()->addDay()->toISOString(),
            'video' => UploadedFile::fake()->create('reel.mp4', 2000, 'video/mp4'),
        ], ['Accept' => 'application/json'])
            ->assertUnprocessable()
            ->assertJsonPath('errors.video.0', 'Could not use the video: it lasts 1.2 s, it must be between 3 seconds and 15 minutes.');

        $this->assertSame(0, Schedule::count());
        $this->assertSame(0, ContentProject::count());
    }

    public function test_store_rejects_http_and_private_video_urls(): void
    {
        [$user, $account] = $this->accountFor('instagram');
        Sanctum::actingAs($user);
        Http::fake();

        $this->postJson('/api/posts', [
            'social_account_id' => $account->id,
            'publish_at' => now()->addDay()->toISOString(),
            'video_url' => 'http://cdn.example.com/reel.mp4',
        ])->assertUnprocessable()->assertJsonValidationErrors('video_url');

        $this->postJson('/api/posts', [
            'social_account_id' => $account->id,
            'publish_at' => now()->addDay()->toISOString(),
            'video_url' => 'https://127.0.0.1/reel.mp4',
        ])->assertUnprocessable()->assertJsonValidationErrors('video_url');

        Http::assertNothingSent();
        $this->assertSame(0, Schedule::count());
    }

    public function test_store_rejects_a_video_for_another_users_account(): void
    {
        [$user] = $this->accountFor('instagram');
        $other = SocialAccount::factory()->create(['provider' => 'instagram']);
        Sanctum::actingAs($user);
        $this->fakeProbe(15);

        $this->post('/api/posts', [
            'social_account_id' => $other->id,
            'publish_at' => now()->addDay()->toISOString(),
            'video' => UploadedFile::fake()->create('reel.mp4', 2000, 'video/mp4'),
        ], ['Accept' => 'application/json'])->assertNotFound();

        $this->assertSame(0, Schedule::count());
    }

    public function test_update_duplicate_and_delete(): void
    {
        [$user, $account] = $this->accountFor('tiktok');
        $schedule = Schedule::factory()->create([
            'social_account_id' => $account->id,
            'content_project_id' => ContentProject::factory()->create(['workspace_id' => $account->workspace_id])->id,
            'publish_at' => now()->addDay(),
            'status' => ScheduleStatus::Pending,
        ]);
        Sanctum::actingAs($user);

        $this->patchJson("/api/posts/{$schedule->id}", ['caption' => 'nova', 'publish_at' => now()->addDays(2)->toISOString()])
            ->assertOk()
            ->assertJsonPath('data.caption', 'nova');

        $this->postJson("/api/posts/{$schedule->id}/duplicate", ['publish_at' => now()->addDays(3)->toISOString()])
            ->assertCreated();
        $this->assertSame(2, Schedule::count());

        $this->deleteJson("/api/posts/{$schedule->id}")->assertNoContent();
        $this->assertModelMissing($schedule);
    }

    public function test_cannot_touch_other_users_posts(): void
    {
        [$user] = $this->accountFor('tiktok');
        [, $otherAccount] = $this->accountFor('tiktok');
        $schedule = Schedule::factory()->create(['social_account_id' => $otherAccount->id]);
        Sanctum::actingAs($user);

        $this->deleteJson("/api/posts/{$schedule->id}")->assertForbidden();
        $this->getJson('/api/posts')->assertOk()->assertJsonCount(0, 'data');
    }

    private function fakeProbe(float $seconds): void
    {
        Process::fake(['*' => Process::result(json_encode([
            'streams' => [['codec_type' => 'video'], ['codec_type' => 'audio']],
            'format' => ['duration' => (string) $seconds],
        ]))]);
    }

    private function fakePublicDns(): void
    {
        $this->app->instance(PostService::class, new class extends PostService
        {
            protected function publicIpFor(string $host): ?string
            {
                return '93.184.216.34';
            }
        });
    }

    /**
     * @return array{0: User, 1: SocialAccount}
     */
    private function accountFor(string $provider): array
    {
        $user = User::factory()->canPost()->create();
        $workspace = Workspace::factory()->create(['owner_id' => $user->id]);
        $account = SocialAccount::factory()->create(['workspace_id' => $workspace->id, 'provider' => $provider]);

        return [$user, $account];
    }
}
