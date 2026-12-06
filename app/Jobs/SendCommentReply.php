<?php

namespace App\Jobs;

use App\Models\CommentReply;
use App\Services\Social\Instagram\InstagramSdk;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Http\Client\RequestException;
use Illuminate\Support\Facades\Log;
use Throwable;

/**
 * Sends the DM (private reply) and, when the rule has one, the public reply
 * under the comment. A failed public reply does not undo a DM that went out.
 */
class SendCommentReply implements ShouldQueue
{
    use Queueable;

    public int $tries = 1;

    public function __construct(public CommentReply $reply) {}

    public function handle(InstagramSdk $sdk): void
    {
        $reply = $this->reply->fresh(['rule', 'socialAccount']);

        if (! $reply || $reply->status !== 'pending') {
            return;
        }

        $rule = $reply->rule;
        $account = $reply->socialAccount;

        if (! $rule || ! $account) {
            $reply->update(['status' => 'skipped', 'error' => 'Rule or account removed.']);

            return;
        }

        try {
            $sdk->sendPrivateReply($account->access_token, (string) $account->provider_id, $reply->comment_id, $rule->dm_message);
        } catch (Throwable $exception) {
            $reply->update(['status' => 'failed', 'error' => $this->errorMessage($exception)]);
            Log::warning('[Instagram] Comment DM failed', ['comment_reply_id' => $reply->id, 'error' => $this->errorMessage($exception)]);

            return;
        }

        $reply->update(['status' => 'sent', 'sent_at' => now(), 'error' => null]);

        if (filled($rule->public_reply)) {
            try {
                $sdk->replyToComment($account->access_token, $reply->comment_id, (string) $rule->public_reply);
            } catch (Throwable $exception) {
                $reply->update(['error' => 'Public reply failed: '.$this->errorMessage($exception)]);
            }
        }
    }

    private function errorMessage(Throwable $exception): string
    {
        if ($exception instanceof RequestException) {
            return (string) ($exception->response->json('error.message') ?? $exception->getMessage());
        }

        return $exception->getMessage();
    }
}
