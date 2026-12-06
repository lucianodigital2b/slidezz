<?php

namespace App\Services\Social\Instagram;

use App\Jobs\SendCommentReply;
use App\Models\CommentReply;
use App\Models\CommentReplyRule;
use App\Models\SocialAccount;

/**
 * Turns an Instagram `comments` webhook into a "comment X, get the DM" reply:
 * finds the first active rule of the account that matches the comment, records
 * it (once per comment) and queues the DM.
 */
class CommentAutoReplier
{
    /**
     * @param  array<string, mixed>  $comment  The webhook `value` of a `comments` change.
     */
    public function handle(SocialAccount $account, array $comment): ?CommentReply
    {
        $commentId = (string) ($comment['id'] ?? '');
        $mediaId = (string) data_get($comment, 'media.id', '');
        $text = (string) ($comment['text'] ?? '');

        if ($commentId === '' || $this->isFromTheAccountItself($account, $comment)) {
            return null;
        }

        $rule = CommentReplyRule::where('social_account_id', $account->id)
            ->where('status', 'active')
            ->orderByRaw('platform_post_id is null')
            ->orderBy('id')
            ->get()
            ->first(fn (CommentReplyRule $rule): bool => $rule->matches($mediaId, $text));

        if (! $rule) {
            return null;
        }

        $reply = CommentReply::firstOrCreate(
            ['comment_id' => $commentId],
            [
                'comment_reply_rule_id' => $rule->id,
                'social_account_id' => $account->id,
                'platform_post_id' => $mediaId !== '' ? $mediaId : null,
                'commenter_id' => data_get($comment, 'from.id'),
                'commenter_username' => data_get($comment, 'from.username'),
                'comment_text' => $text,
                'status' => 'pending',
            ],
        );

        // Meta retries deliveries: a comment already recorded is not sent again.
        if ($reply->wasRecentlyCreated) {
            SendCommentReply::dispatch($reply);
        }

        return $reply;
    }

    /**
     * The account's own comments (including the public replies this feature
     * posts) come back through the webhook too and must never trigger a rule.
     *
     * @param  array<string, mixed>  $comment
     */
    private function isFromTheAccountItself(SocialAccount $account, array $comment): bool
    {
        $fromId = (string) data_get($comment, 'from.id', '');
        $fromUsername = strtolower((string) data_get($comment, 'from.username', ''));

        return ($fromId !== '' && $fromId === (string) $account->provider_id)
            || ($fromUsername !== '' && $fromUsername === strtolower(ltrim((string) $account->handle, '@')));
    }
}
