<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Support\Collection;

/**
 * Access code for beta testers: redeeming it unlocks the app for `days`
 * (users.beta_expires_at, counted in hasPremiumAccess) and adds `credits`
 * managed image credits. See BetaCodeRedeemer.
 */
class BetaCode extends Model
{
    /** No 0/O/1/I/L, so a code read aloud or typed from a print is unambiguous. */
    private const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

    protected $fillable = ['code', 'note', 'days', 'credits', 'max_uses', 'expires_at', 'disabled_at'];

    protected function casts(): array
    {
        return [
            'days' => 'integer',
            'credits' => 'integer',
            'max_uses' => 'integer',
            'uses' => 'integer',
            'expires_at' => 'datetime',
            'disabled_at' => 'datetime',
        ];
    }

    /**
     * @return BelongsToMany<User, $this>
     */
    public function users(): BelongsToMany
    {
        return $this->belongsToMany(User::class, 'beta_code_redemptions')->withTimestamps();
    }

    public static function normalize(string $code): string
    {
        return strtoupper((string) preg_replace('/\s+/', '', $code));
    }

    public function isUsable(): bool
    {
        return $this->disabled_at === null
            && ($this->expires_at === null || $this->expires_at->isFuture())
            && ($this->max_uses === null || $this->uses < $this->max_uses);
    }

    public function link(): string
    {
        return route('beta.link', $this->code);
    }

    /**
     * Create `count` codes with the same terms. With a custom `code` only one
     * code is created (a shared code is meant for a group: give it max_uses).
     *
     * @param  array{code?: ?string, note?: ?string, days: int, credits?: int, max_uses?: ?int, expires_at?: mixed}  $attributes
     * @return Collection<int, self>
     */
    public static function issue(array $attributes, int $count = 1): Collection
    {
        $custom = filled($attributes['code'] ?? null) ? self::normalize($attributes['code']) : null;
        $count = $custom ? 1 : max(1, $count);

        return collect(range(1, $count))->map(fn () => self::create([
            ...$attributes,
            'code' => $custom ?? self::uniqueCode(),
        ]));
    }

    private static function uniqueCode(): string
    {
        do {
            $suffix = collect(range(1, 6))
                ->map(fn () => self::ALPHABET[random_int(0, strlen(self::ALPHABET) - 1)])
                ->implode('');
            $code = 'BETA-'.$suffix;
        } while (self::where('code', $code)->exists());

        return $code;
    }
}
