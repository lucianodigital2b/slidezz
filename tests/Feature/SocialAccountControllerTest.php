<?php

namespace Tests\Feature;

use App\Models\SocialAccount;
use App\Models\User;
use App\Models\Workspace;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class SocialAccountControllerTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        // CI has no Instagram app keys in .env; the publisher needs strings.
        config([
            'services.instagram.client_id' => 'test-app-id',
            'services.instagram.client_secret' => 'test-app-secret',
        ]);
    }

    public function test_unauthenticated_user_is_redirected_from_index(): void
    {
        $this->get('/social-accounts')->assertRedirect('/login');
    }

    public function test_authenticated_user_can_view_social_accounts_page(): void
    {
        $user = User::factory()->canPost()->create();

        $this->actingAs($user)
            ->get('/social-accounts')
            ->assertRedirect('/settings/profile');
    }

    public function test_only_accounts_from_users_workspaces_are_returned(): void
    {
        $user = User::factory()->canPost()->create();
        $workspace = Workspace::factory()->create(['owner_id' => $user->id]);
        $ownAccount = SocialAccount::factory()->create(['workspace_id' => $workspace->id]);

        $otherWorkspace = Workspace::factory()->create();
        SocialAccount::factory()->create(['workspace_id' => $otherWorkspace->id]);

        $this->actingAs($user)
            ->get('/settings/profile')
            ->assertInertia(fn ($page) => $page
                ->has('socialAccounts', 1)
                ->where('socialAccounts.0.id', $ownAccount->id)
            );
    }

    public function test_connect_redirects_unauthenticated_user(): void
    {
        $this->get('/social-accounts/tiktok/connect')->assertRedirect('/login');
    }

    public function test_instagram_connect_is_open_without_insights_scope_for_regular_user(): void
    {
        config(['services.instagram.feature_user_ids' => '']);

        $user = User::factory()->create();

        $location = $this->actingAs($user)
            ->get('/social-accounts/instagram/connect')
            ->assertRedirect()
            ->headers->get('Location');

        $this->assertStringContainsString('scope=instagram_business_basic%2Cinstagram_business_content_publish&', $location);
        $this->assertStringNotContainsString('manage_insights', $location);
    }

    public function test_instagram_connect_is_allowed_for_listed_user(): void
    {
        $user = User::factory()->canPost()->create();
        config(['services.instagram.feature_user_ids' => "999,{$user->id}"]);

        $this->actingAs($user)
            ->get('/social-accounts/instagram/connect')
            ->assertRedirect();
    }

    public function test_instagram_connect_url_skips_force_reauth_and_encodes_scope_once(): void
    {
        $user = User::factory()->canPost()->create();
        config(['services.instagram.feature_user_ids' => (string) $user->id]);

        $location = $this->actingAs($user)
            ->get('/social-accounts/instagram/connect')
            ->headers->get('Location');

        $this->assertStringNotContainsString('force_reauth', $location);
        $this->assertStringContainsString('scope=instagram_business_basic%2Cinstagram_business_content_publish%2Cinstagram_business_manage_insights', $location);
    }

    public function test_connect_creates_workspace_if_none_exists(): void
    {
        $user = User::factory()->canPost()->create();

        $this->assertDatabaseMissing('workspaces', ['owner_id' => $user->id]);

        $this->actingAs($user)
            ->get('/social-accounts/tiktok/connect')
            ->assertRedirect();

        $this->assertDatabaseHas('workspaces', ['owner_id' => $user->id]);
    }

    public function test_tiktok_connect_always_shows_the_account_picker(): void
    {
        $user = User::factory()->canPost()->create();

        $response = $this->actingAs($user)->get('/social-accounts/tiktok/connect');

        $this->assertStringContainsString('disable_auto_auth=1', $response->headers->get('Location'));
    }

    public function test_a_workspace_can_hold_several_accounts_of_the_same_platform(): void
    {
        $user = User::factory()->canPost()->create();
        $workspace = Workspace::factory()->create(['owner_id' => $user->id]);
        SocialAccount::factory()->count(2)->create(['workspace_id' => $workspace->id, 'provider' => 'tiktok']);

        $this->actingAs($user)
            ->get('/settings/profile')
            ->assertInertia(fn ($page) => $page->has('socialAccounts', 2));
    }

    public function test_destroy_removes_own_social_account(): void
    {
        $user = User::factory()->canPost()->create();
        $workspace = Workspace::factory()->create(['owner_id' => $user->id]);
        $account = SocialAccount::factory()->create(['workspace_id' => $workspace->id]);

        $this->actingAs($user)
            ->delete("/social-accounts/{$account->id}")
            ->assertRedirect('/settings/profile');

        $this->assertDatabaseMissing('social_accounts', ['id' => $account->id]);
    }

    public function test_instagram_callback_falls_back_to_session_state_when_instagram_omits_it(): void
    {
        Http::fake([
            'api.instagram.com/oauth/access_token' => Http::response(['access_token' => 'short-lived', 'user_id' => '17841400000000001']),
            'graph.instagram.com/*/access_token*' => Http::response(['access_token' => 'long-lived', 'expires_in' => 5_184_000]),
            'graph.instagram.com/access_token*' => Http::response(['access_token' => 'long-lived', 'expires_in' => 5_184_000]),
            'graph.instagram.com/*' => Http::response(['id' => '17841400000000001', 'username' => 'tester', 'name' => 'Tester']),
        ]);

        $user = User::factory()->canPost()->create();
        $workspace = Workspace::factory()->create(['owner_id' => $user->id]);

        $nonce = 'nonce-value';
        $state = rtrim(strtr(base64_encode(json_encode([
            'workspace_id' => $workspace->id,
            'nonce' => $nonce,
            'hmac' => hash_hmac('sha256', $workspace->id.'|'.$nonce, config('app.key')),
        ])), '+/', '-_'), '=');

        // Instagram redirects back with `code` but drops `state`; the controller
        // must recover the state from the session it stashed before redirecting.
        $this->actingAs($user)
            ->withSession(['instagram_oauth_state' => $state])
            ->get('/social-accounts/instagram/callback?code=auth-code')
            ->assertRedirect('/settings/profile')
            ->assertSessionHas('success');

        $this->assertDatabaseHas('social_accounts', [
            'provider' => 'instagram',
            'provider_id' => '17841400000000001',
            'workspace_id' => $workspace->id,
            'handle' => 'tester',
        ]);
    }

    public function test_instagram_callback_downloads_avatar_to_media_disk(): void
    {
        $disk = env('MEDIA_DISK', 'public');
        Storage::fake($disk);

        // Instagram CDN avatar URLs expire, so we download and re-host them.
        $expiringAvatar = 'https://scontent.cdninstagram.com/v/t51.82787-19/'.str_repeat('a', 600).'.jpg?oe=expires';

        Http::fake([
            'api.instagram.com/oauth/access_token' => Http::response(['access_token' => 'short-lived', 'user_id' => '27215298438096407']),
            'graph.instagram.com/access_token*' => Http::response(['access_token' => 'long-lived', 'expires_in' => 5_184_000]),
            'graph.instagram.com/*' => Http::response(['id' => '27215298438096407', 'username' => 'dailyhair.app', 'profile_picture_url' => $expiringAvatar]),
            'scontent.cdninstagram.com/*' => Http::response('fake-image-bytes', 200),
        ]);

        $user = User::factory()->canPost()->create();
        $workspace = Workspace::factory()->create(['owner_id' => $user->id]);

        $nonce = 'nonce-value';
        $state = rtrim(strtr(base64_encode(json_encode([
            'workspace_id' => $workspace->id,
            'nonce' => $nonce,
            'hmac' => hash_hmac('sha256', $workspace->id.'|'.$nonce, config('app.key')),
        ])), '+/', '-_'), '=');

        $this->actingAs($user)
            ->withSession(['instagram_oauth_state' => $state])
            ->get('/social-accounts/instagram/callback?code=auth-code')
            ->assertRedirect('/settings/profile')
            ->assertSessionHas('success');

        // The avatar file is re-hosted on our media disk...
        Storage::disk($disk)->assertExists('instagram/avatars/27215298438096407.jpg');

        // ...and the stored avatar no longer points at the expiring Instagram CDN URL.
        $account = SocialAccount::where('provider_id', '27215298438096407')->firstOrFail();
        $this->assertNotEquals($expiringAvatar, $account->avatar);
        $this->assertStringNotContainsString('scontent.cdninstagram.com', (string) $account->avatar);
    }

    public function test_tiktok_callback_downloads_avatar_to_media_disk(): void
    {
        $disk = config('filesystems.media_disk');
        Storage::fake($disk);

        // TikTok CDN avatar URLs are signed and expire after a few days.
        $expiringAvatar = 'https://p16-sign-va.tiktokcdn.com/avatar.jpeg?x-expires=1760000000&x-signature=abc';

        Http::fake([
            'open.tiktokapis.com/v2/oauth/token/' => Http::response(['access_token' => 'act', 'refresh_token' => 'rft', 'expires_in' => 86400]),
            'open.tiktokapis.com/v2/user/info/*' => Http::response(['data' => ['user' => ['open_id' => '-000abc', 'display_name' => 'dailyhair.app', 'avatar_url' => $expiringAvatar]]]),
            'p16-sign-va.tiktokcdn.com/*' => Http::response('fake-image-bytes', 200),
        ]);

        $user = User::factory()->canPost()->create();
        $workspace = Workspace::factory()->create(['owner_id' => $user->id]);

        $this->actingAs($user)
            ->withSession(['tiktok_oauth_state' => 'state-123', 'current_workspace_id' => $workspace->id])
            ->get('/social-accounts/tiktok/callback?code=auth-code&state=state-123')
            ->assertRedirect('/settings/profile')
            ->assertSessionHas('success');

        Storage::disk($disk)->assertExists('tiktok/avatars/-000abc.jpg');

        $account = SocialAccount::where('provider_id', '-000abc')->firstOrFail();
        $this->assertStringNotContainsString('tiktokcdn.com', (string) $account->avatar);
    }

    public function test_store_avatars_command_rehosts_expired_tiktok_avatars(): void
    {
        $disk = config('filesystems.media_disk');
        Storage::fake($disk);

        Http::fake([
            'open.tiktokapis.com/v2/user/info/*' => Http::response(['data' => ['user' => ['open_id' => '-000abc', 'avatar_url' => 'https://p16-sign-va.tiktokcdn.com/new.jpeg?x-expires=1']]]),
            'p16-sign-va.tiktokcdn.com/*' => Http::response('fake-image-bytes', 200),
        ]);

        $account = SocialAccount::factory()->create([
            'provider' => 'tiktok',
            'provider_id' => '-000abc',
            'avatar' => 'https://p16-sign-va.tiktokcdn.com/old.jpeg?x-expires=1',
            'expires_at' => now()->addDay(),
        ]);

        $this->artisan('social:store-avatars')->assertSuccessful();

        Storage::disk($disk)->assertExists('tiktok/avatars/-000abc.jpg');
        $this->assertStringNotContainsString('tiktokcdn.com', (string) $account->fresh()->avatar);
    }

    public function test_instagram_callback_rejects_tampered_state(): void
    {
        $user = User::factory()->canPost()->create();
        $workspace = Workspace::factory()->create(['owner_id' => $user->id]);

        $state = rtrim(strtr(base64_encode(json_encode([
            'workspace_id' => $workspace->id,
            'nonce' => 'nonce-value',
            'hmac' => 'forged-hmac',
        ])), '+/', '-_'), '=');

        $this->actingAs($user)
            ->withSession(['instagram_oauth_state' => $state])
            ->get('/social-accounts/instagram/callback?code=auth-code')
            ->assertRedirect('/settings/profile')
            ->assertSessionHas('error');

        $this->assertDatabaseMissing('social_accounts', ['provider' => 'instagram']);
    }

    public function test_destroy_cannot_remove_other_users_social_account(): void
    {
        $user = User::factory()->canPost()->create();
        $otherWorkspace = Workspace::factory()->create();
        $otherAccount = SocialAccount::factory()->create(['workspace_id' => $otherWorkspace->id]);

        $this->actingAs($user)
            ->delete("/social-accounts/{$otherAccount->id}")
            ->assertStatus(404);

        $this->assertDatabaseHas('social_accounts', ['id' => $otherAccount->id]);
    }
}
