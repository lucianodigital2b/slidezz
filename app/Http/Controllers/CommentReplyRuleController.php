<?php

namespace App\Http\Controllers;

use App\Models\AccountPost;
use App\Models\CommentReply;
use App\Models\CommentReplyRule;
use App\Models\SocialAccount;
use App\Models\Workspace;
use App\Services\Social\InstagramPublisher;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Comment-to-DM rules: "comment LINK on this post and get the link in your DM".
 */
class CommentReplyRuleController extends Controller
{
    public function index(Request $request): Response
    {
        $workspace = $this->workspace($request);

        $accounts = SocialAccount::where('workspace_id', $workspace->id)
            ->where('provider', 'instagram')
            ->get(['id', 'handle', 'avatar']);

        $posts = AccountPost::whereIn('social_account_id', $accounts->pluck('id'))
            ->orderByDesc('posted_at')
            ->limit(120)
            ->get(['social_account_id', 'platform_post_id', 'caption', 'thumbnail_url', 'permalink', 'posted_at']);

        $rules = CommentReplyRule::where('workspace_id', $workspace->id)
            ->with('socialAccount:id,handle,avatar')
            ->withCount([
                'replies as sent_count' => fn ($query) => $query->where('status', 'sent'),
                'replies as failed_count' => fn ($query) => $query->where('status', 'failed'),
            ])
            ->latest('id')
            ->get()
            ->map(fn (CommentReplyRule $rule): array => [
                'id' => $rule->id,
                'name' => $rule->name,
                'status' => $rule->status,
                'social_account' => $rule->socialAccount?->only(['id', 'handle', 'avatar']),
                'platform_post_id' => $rule->platform_post_id,
                'keywords' => $rule->keywords ?? [],
                'dm_message' => $rule->dm_message,
                'public_reply' => $rule->public_reply,
                'sent_count' => $rule->sent_count,
                'failed_count' => $rule->failed_count,
            ])
            ->all();

        $recentReplies = CommentReply::whereIn('social_account_id', $accounts->pluck('id'))
            ->with('rule:id,name')
            ->latest('id')
            ->limit(30)
            ->get()
            ->map(fn (CommentReply $reply): array => [
                'id' => $reply->id,
                'rule_name' => $reply->rule?->name,
                'commenter_username' => $reply->commenter_username,
                'comment_text' => $reply->comment_text,
                'status' => $reply->status,
                'error' => $reply->error,
                'created_at' => $reply->created_at?->toIso8601String(),
            ])
            ->all();

        return Inertia::render('AutoReplies', [
            'rules' => $rules,
            'instagramAccounts' => $accounts->all(),
            'posts' => $posts->map(fn (AccountPost $post): array => [
                'social_account_id' => $post->social_account_id,
                'platform_post_id' => $post->platform_post_id,
                'caption' => $post->caption,
                'thumbnail_url' => $post->thumbnail_url,
                'posted_at' => $post->posted_at?->toIso8601String(),
            ])->all(),
            'recentReplies' => $recentReplies,
        ]);
    }

    public function store(Request $request, InstagramPublisher $instagram): RedirectResponse
    {
        $workspace = $this->workspace($request);
        $validated = $this->validated($request, $workspace);

        $rule = CommentReplyRule::create([...$validated, 'workspace_id' => $workspace->id]);

        if (! $instagram->subscribeToWebhooks($rule->socialAccount)) {
            return back()->with('error', "Regra criada, mas o Instagram não liberou os comentários de @{$rule->socialAccount->handle}. Reconecte a conta e aceite as permissões de comentários e mensagens.");
        }

        return back()->with('success', 'Regra criada. Os próximos comentários que baterem com ela recebem a DM.');
    }

    public function update(Request $request, CommentReplyRule $commentReplyRule): RedirectResponse
    {
        $workspace = $this->workspace($request);
        $this->authorizeRule($commentReplyRule, $workspace);

        $commentReplyRule->update($this->validated($request, $workspace));

        return back()->with('success', 'Regra atualizada.');
    }

    public function destroy(Request $request, CommentReplyRule $commentReplyRule): RedirectResponse
    {
        $this->authorizeRule($commentReplyRule, $this->workspace($request));

        $commentReplyRule->delete();

        return back()->with('success', 'Regra removida.');
    }

    /**
     * @return array{social_account_id: int, name: string, platform_post_id: string|null, keywords: list<string>, dm_message: string, public_reply: string|null, status: string}
     */
    private function validated(Request $request, Workspace $workspace): array
    {
        $validated = $request->validate([
            'social_account_id' => ['required', 'integer'],
            'name' => ['required', 'string', 'max:120'],
            'platform_post_id' => ['nullable', 'string', 'max:64'],
            'keywords' => ['nullable', 'array', 'max:20'],
            'keywords.*' => ['nullable', 'string', 'max:60'],
            'dm_message' => ['required', 'string', 'max:1000'],
            'public_reply' => ['nullable', 'string', 'max:300'],
            'status' => ['nullable', Rule::in(['active', 'paused'])],
        ]);

        SocialAccount::where('workspace_id', $workspace->id)
            ->where('provider', 'instagram')
            ->findOrFail($validated['social_account_id']);

        return [
            'social_account_id' => (int) $validated['social_account_id'],
            'name' => $validated['name'],
            'platform_post_id' => filled($validated['platform_post_id'] ?? null) ? $validated['platform_post_id'] : null,
            'keywords' => array_values(array_filter(array_map(fn (?string $keyword): string => trim((string) $keyword), $validated['keywords'] ?? []))),
            'dm_message' => $validated['dm_message'],
            'public_reply' => filled($validated['public_reply'] ?? null) ? $validated['public_reply'] : null,
            'status' => $validated['status'] ?? 'active',
        ];
    }

    private function workspace(Request $request): Workspace
    {
        return Workspace::where('owner_id', $request->user()->id)->firstOrFail();
    }

    private function authorizeRule(CommentReplyRule $rule, Workspace $workspace): void
    {
        abort_unless($rule->workspace_id === $workspace->id, 403);
    }
}
