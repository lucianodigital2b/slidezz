<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * One comment answered (or attempted) by a {@see CommentReplyRule}. The unique
 * comment_id keeps Meta's webhook retries from sending the same DM twice.
 */
class CommentReply extends Model
{
    protected $fillable = [
        'comment_reply_rule_id',
        'social_account_id',
        'comment_id',
        'platform_post_id',
        'commenter_id',
        'commenter_username',
        'comment_text',
        'status',
        'error',
        'sent_at',
    ];

    protected $casts = [
        'sent_at' => 'datetime',
    ];

    public function rule(): BelongsTo
    {
        return $this->belongsTo(CommentReplyRule::class, 'comment_reply_rule_id');
    }

    public function socialAccount(): BelongsTo
    {
        return $this->belongsTo(SocialAccount::class);
    }
}
