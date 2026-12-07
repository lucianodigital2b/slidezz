<?php

namespace Tests\Feature;

use App\Jobs\SendCommentReply;
use App\Models\CommentReply;
use App\Models\CommentReplyRule;
use App\Models\SocialAccount;
use App\Models\User;
use App\Models\Workspace;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Bus;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class CommentAutoReplyTest extends TestCase
{
    use RefreshDatabase;

    // --- matching ---

    public function test_keywords_match_whole_words_ignoring_case_and_accents(): void
    {
        $rule = CommentReplyRule::factory()->make(['keywords' => ['link', 'quero']]);

        $this->assertTrue($rule->matches('media_1', 'LINK'));
        $this->assertTrue($rule->matches('media_1', 'manda o línk pfv!'));
        $this->assertTrue($rule->matches('media_1', 'Quero!!'));
        $this->assertFalse($rule->matches('media_1', 'meu linkedin'));
        $this->assertFalse($rule->matches('media_1', 'amei o post'));
    }

    public function test_a_rule_without_keywords_matches_any_comment_and_a_post_rule_only_its_post(): void
    {
        $anyComment = CommentReplyRule::factory()->make(['keywords' => []]);
        $onePost = CommentReplyRule::factory()->make(['keywords' => ['link'], 'platform_post_id' => 'media_1']);

        $this->assertTrue($anyComment->matches('media_9', 'amei'));
        $this->assertTrue($onePost->matches('media_1', 'link'));
        $this->assertFalse($onePost->matches('media_2', 'link'));
    }

    // --- webhook ---

    public function test_a_matching_comment_is_recorded_once_and_the_dm_is_queued(): void
    {
        Bus::fake();
        config(['services.instagram.client_secret' => null]);

        $account = SocialAccount::factory()->create(['provider' => 'instagram', 'provider_id' => 'ig_1', 'handle' => 'slidezz.app']);
        $rule = CommentReplyRule::factory()->create(['workspace_id' => $account->workspace_id, 'social_account_id' => $account->id]);

        $payload = $this->commentPayload('ig_1', 'comment_1', 'LINK por favor', ['id' => 'fan_1', 'username' => 'fan']);

        $this->postJson('/webhooks/instagram', $payload)->assertOk();
        // Meta retries the same delivery.
        $this->postJson('/webhooks/instagram', $payload)->assertOk();

        $this->assertSame(1, CommentReply::count());
        $reply = CommentReply::first();
        $this->assertSame($rule->id, $reply->comment_reply_rule_id);
        $this->assertSame('fan', $reply->commenter_username);
        $this->assertSame('pending', $reply->status);
        Bus::assertDispatchedTimes(SendCommentReply::class, 1);
    }

    public function test_the_accounts_own_comments_paused_rules_and_other_words_are_ignored(): void
    {
        Bus::fake();
        config(['services.instagram.client_secret' => null]);

        $account = SocialAccount::factory()->create(['provider' => 'instagram', 'provider_id' => 'ig_1', 'handle' => 'slidezz.app']);
        CommentReplyRule::factory()->create(['workspace_id' => $account->workspace_id, 'social_account_id' => $account->id]);
        CommentReplyRule::factory()->paused()->create([
            'workspace_id' => $account->workspace_id,
            'social_account_id' => $account->id,
            'keywords' => ['quero'],
        ]);

        $this->postJson('/webhooks/instagram', $this->commentPayload('ig_1', 'c_own', 'link', ['id' => 'ig_1', 'username' => 'slidezz.app']))->assertOk();
        $this->postJson('/webhooks/instagram', $this->commentPayload('ig_1', 'c_paused', 'quero', ['id' => 'fan_1', 'username' => 'fan']))->assertOk();
        $this->postJson('/webhooks/instagram', $this->commentPayload('ig_1', 'c_other', 'amei', ['id' => 'fan_1', 'username' => 'fan']))->assertOk();

        $this->assertSame(0, CommentReply::count());
        Bus::assertNotDispatched(SendCommentReply::class);
    }

    public function test_a_post_specific_rule_wins_over_an_all_posts_rule(): void
    {
        Bus::fake();
        config(['services.instagram.client_secret' => null]);

        $account = SocialAccount::factory()->create(['provider' => 'instagram', 'provider_id' => 'ig_1']);
        CommentReplyRule::factory()->create(['workspace_id' => $account->workspace_id, 'social_account_id' => $account->id]);
        $postRule = CommentReplyRule::factory()->create([
            'workspace_id' => $account->workspace_id,
            'social_account_id' => $account->id,
            'platform_post_id' => 'media_1',
        ]);

        $this->postJson('/webhooks/instagram', $this->commentPayload('ig_1', 'comment_1', 'link', ['id' => 'fan_1', 'username' => 'fan']))->assertOk();

        $this->assertSame($postRule->id, CommentReply::first()->comment_reply_rule_id);
    }

    // --- sending ---

    public function test_the_job_sends_the_private_reply_and_the_public_reply(): void
    {
        Http::fake([
            'graph.instagram.com/*/ig_1/messages' => Http::response(['recipient_id' => 'fan_1', 'message_id' => 'm_1']),
            'graph.instagram.com/*/comment_1/replies' => Http::response(['id' => 'reply_1']),
        ]);

        $account = SocialAccount::factory()->create(['provider' => 'instagram', 'provider_id' => 'ig_1', 'access_token' => 'token']);
        $rule = CommentReplyRule::factory()->create([
            'workspace_id' => $account->workspace_id,
            'social_account_id' => $account->id,
            'dm_message' => 'Aqui o link',
            'public_reply' => 'Te mandei na DM!',
        ]);
        $reply = CommentReply::create([
            'comment_reply_rule_id' => $rule->id,
            'social_account_id' => $account->id,
            'comment_id' => 'comment_1',
            'status' => 'pending',
        ]);

        SendCommentReply::dispatchSync($reply);

        $reply->refresh();
        $this->assertSame('sent', $reply->status);
        $this->assertNotNull($reply->sent_at);
        $this->assertNull($reply->error);

        Http::assertSent(fn ($request) => str_ends_with($request->url(), '/ig_1/messages')
            && $request['recipient'] === ['comment_id' => 'comment_1']
            && $request['message'] === ['text' => 'Aqui o link']);
        Http::assertSent(fn ($request) => str_ends_with($request->url(), '/comment_1/replies')
            && $request['message'] === 'Te mandei na DM!');
    }

    public function test_a_failed_dm_is_marked_failed_with_metas_message(): void
    {
        Http::fake([
            'graph.instagram.com/*' => Http::response(['error' => ['message' => 'This message is sent outside of allowed window.']], 400),
        ]);

        $account = SocialAccount::factory()->create(['provider' => 'instagram', 'provider_id' => 'ig_1']);
        $rule = CommentReplyRule::factory()->create(['workspace_id' => $account->workspace_id, 'social_account_id' => $account->id]);
        $reply = CommentReply::create([
            'comment_reply_rule_id' => $rule->id,
            'social_account_id' => $account->id,
            'comment_id' => 'comment_1',
            'status' => 'pending',
        ]);

        SendCommentReply::dispatchSync($reply);

        $reply->refresh();
        $this->assertSame('failed', $reply->status);
        $this->assertSame('This message is sent outside of allowed window.', $reply->error);
    }

    // --- rules screen ---

    public function test_the_screen_is_only_for_auto_reply_testers(): void
    {
        [$user] = $this->tester();
        config(['services.instagram.feature_user_ids' => '']);

        $this->actingAs($user)->get('/auto-replies')->assertRedirect(route('dashboard'));
    }

    public function test_it_lists_the_workspace_rules(): void
    {
        [$user, $workspace, $account] = $this->tester();
        CommentReplyRule::factory()->create(['workspace_id' => $workspace->id, 'social_account_id' => $account->id, 'name' => 'E-book']);
        CommentReplyRule::factory()->create(['name' => 'De outra pessoa']);

        $this->withoutVite()->actingAs($user)
            ->get('/auto-replies')
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->component('AutoReplies')
                ->has('rules', 1)
                ->where('rules.0.name', 'E-book')
                ->has('instagramAccounts', 1)
            );
    }

    public function test_creating_a_rule_subscribes_the_account_to_webhooks(): void
    {
        Http::fake(['graph.instagram.com/*/subscribed_apps' => Http::response(['success' => true])]);
        [$user, $workspace, $account] = $this->tester();

        $this->actingAs($user)
            ->post('/auto-replies', [
                'social_account_id' => $account->id,
                'name' => 'E-book',
                'platform_post_id' => 'media_1',
                'keywords' => [' link ', '', 'quero'],
                'dm_message' => 'Aqui o link',
            ])
            ->assertRedirect()
            ->assertSessionHas('success');

        $rule = CommentReplyRule::first();
        $this->assertSame($workspace->id, $rule->workspace_id);
        $this->assertSame(['link', 'quero'], $rule->keywords);
        $this->assertSame('active', $rule->status);

        Http::assertSent(fn ($request) => str_ends_with($request->url(), "/{$account->provider_id}/subscribed_apps")
            && $request['subscribed_fields'] === 'comments,messages');
    }

    public function test_a_rule_cannot_use_another_workspaces_account(): void
    {
        [$user] = $this->tester();
        $otherAccount = SocialAccount::factory()->create(['provider' => 'instagram']);

        $this->actingAs($user)
            ->post('/auto-replies', [
                'social_account_id' => $otherAccount->id,
                'name' => 'E-book',
                'dm_message' => 'Aqui o link',
            ])
            ->assertNotFound();

        $this->assertSame(0, CommentReplyRule::count());
    }

    public function test_another_workspaces_rule_cannot_be_changed_or_deleted(): void
    {
        [$user] = $this->tester();
        $rule = CommentReplyRule::factory()->create();

        $this->actingAs($user)->delete("/auto-replies/{$rule->id}")->assertForbidden();
        $this->assertModelExists($rule);
    }

    /**
     * @param  array{id: string, username: string}  $from
     * @return array<string, mixed>
     */
    private function commentPayload(string $igAccountId, string $commentId, string $text, array $from): array
    {
        return [
            'object' => 'instagram',
            'entry' => [[
                'id' => $igAccountId,
                'changes' => [[
                    'field' => 'comments',
                    'value' => [
                        'id' => $commentId,
                        'text' => $text,
                        'from' => $from,
                        'media' => ['id' => 'media_1', 'media_product_type' => 'FEED'],
                    ],
                ]],
            ]],
        ];
    }

    /**
     * @return array{0: User, 1: Workspace, 2: SocialAccount}
     */
    private function tester(): array
    {
        $user = User::factory()->create(['onboarding_completed_at' => now()]);
        config(['services.instagram.feature_user_ids' => (string) $user->id]);
        // CI has no Instagram app in its env; the publisher needs one to build.
        config([
            'services.instagram.client_id' => 'test-app-id',
            'services.instagram.client_secret' => 'test-app-secret',
            'services.instagram.redirect' => 'https://slidezz.test/auth/instagram/callback',
        ]);
        $workspace = Workspace::factory()->create(['owner_id' => $user->id]);
        $account = SocialAccount::factory()->create(['workspace_id' => $workspace->id, 'provider' => 'instagram']);

        return [$user, $workspace, $account];
    }
}
