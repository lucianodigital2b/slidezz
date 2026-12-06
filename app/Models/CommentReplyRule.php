<?php

namespace App\Models;

use Database\Factories\CommentReplyRuleFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Str;

/**
 * "Comment X and get the link in your DM": when someone comments on one of the
 * account's posts (or on a given post) with one of the keywords, the account
 * answers with a private reply (DM) and, optionally, a public reply.
 */
class CommentReplyRule extends Model
{
    /** @use HasFactory<CommentReplyRuleFactory> */
    use HasFactory;

    protected $fillable = [
        'workspace_id',
        'social_account_id',
        'name',
        'platform_post_id',
        'keywords',
        'dm_message',
        'public_reply',
        'status',
    ];

    protected $casts = [
        'keywords' => 'array',
    ];

    public function workspace(): BelongsTo
    {
        return $this->belongsTo(Workspace::class);
    }

    public function socialAccount(): BelongsTo
    {
        return $this->belongsTo(SocialAccount::class);
    }

    public function replies(): HasMany
    {
        return $this->hasMany(CommentReply::class);
    }

    public function isActive(): bool
    {
        return $this->status === 'active';
    }

    /**
     * Whether a comment on the given post triggers this rule. No post means
     * every post of the account; no keywords means any comment. Keywords match
     * as whole words, ignoring case and accents ("LINK", "link!", "Línk").
     */
    public function matches(string $mediaId, string $commentText): bool
    {
        if ($this->platform_post_id && $this->platform_post_id !== $mediaId) {
            return false;
        }

        $keywords = array_values(array_filter(array_map(
            fn ($keyword): string => self::normalize((string) $keyword),
            $this->keywords ?? [],
        )));

        if ($keywords === []) {
            return true;
        }

        $text = self::normalize($commentText);

        foreach ($keywords as $keyword) {
            if (preg_match('/(?<![a-z0-9])'.preg_quote($keyword, '/').'(?![a-z0-9])/', $text) === 1) {
                return true;
            }
        }

        return false;
    }

    private static function normalize(string $text): string
    {
        return trim(Str::lower(Str::ascii($text)));
    }
}
