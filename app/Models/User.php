<?php

namespace App\Models;

// use Illuminate\Contracts\Auth\MustVerifyEmail;
use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Illuminate\Support\Collection;
use Laravel\Cashier\Billable;
use Laravel\Fortify\TwoFactorAuthenticatable;
use Laravel\Sanctum\HasApiTokens;

#[Fillable(['name', 'email', 'password', 'locale'])]
#[Hidden(['password', 'two_factor_secret', 'two_factor_recovery_codes', 'remember_token', 'gemini_api_key', 'anthropic_api_key'])]
class User extends Authenticatable
{
    /** @use HasFactory<UserFactory> */
    use Billable, HasApiTokens, HasFactory, Notifiable, TwoFactorAuthenticatable;

    /** Managed AI-image credits granted once with the lifetime launch deal. */
    public const LIFETIME_WELCOME_CREDITS = 100;

    /** Dashboard languages a user can pick in settings (same codes as resources/js/i18n.ts). */
    public const LOCALES = ['pt', 'en'];

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
            'two_factor_confirmed_at' => 'datetime',
            'onboarding_completed_at' => 'datetime',
            'welcome_shown_at' => 'datetime',
            'trial_ends_at' => 'datetime',
            'lifetime_access_at' => 'datetime',
            'pass_expires_at' => 'datetime',
            'beta_expires_at' => 'datetime',
            'credits_refreshed_at' => 'datetime',
            'can_post' => 'boolean',
            // Stored encrypted at rest; the user pastes their own Gemini key for
            // BYOK image generation. Never exposed (see Hidden above).
            'gemini_api_key' => 'encrypted',
            // Stored encrypted at rest; the user pastes their own Anthropic key for
            // BYOK agent turns. Never exposed (see Hidden above).
            'anthropic_api_key' => 'encrypted',
        ];
    }

    public function hasCompletedOnboarding(): bool
    {
        return $this->onboarding_completed_at !== null;
    }

    /**
     * Whether the user may post to social networks at all (connect accounts,
     * schedule, automations, analytics, reports, API/MCP posts). Open to
     * everyone since Instagram posting is (see canUseInstagram); each network
     * still has its own gate. See EnsureCanPost.
     */
    public function canPost(): bool
    {
        return $this->canUseInstagram() || $this->canUseTikTok();
    }

    /**
     * Instagram posting is open to every user: the Meta app is Live with
     * instagram_business_basic and instagram_business_content_publish
     * approved (App Review passed on 12/11/2026).
     */
    public function canUseInstagram(): bool
    {
        return true;
    }

    /**
     * Users who get the instagram_business_manage_insights scope at Instagram
     * login (views, shares and saves per post). That permission has no
     * advanced access yet, so asking a regular user for it would break the
     * login; only INSTAGRAM_FEATURE_USER_IDS (app testers) get it.
     */
    public function canUseInstagramInsights(): bool
    {
        return $this->featureUserIds('services.instagram.feature_user_ids')->contains($this->id);
    }

    /**
     * Comment-to-DM rules ("comment LINK and get it in your DM") need
     * instagram_business_manage_comments and instagram_business_manage_messages,
     * which have no advanced access yet: INSTAGRAM_FEATURE_USER_IDS only.
     */
    public function canUseInstagramAutoReply(): bool
    {
        return $this->featureUserIds('services.instagram.feature_user_ids')->contains($this->id);
    }

    /**
     * Internal tools hidden from the public (Analytics, UGC campaigns, store
     * screenshots): only INTERNAL_USER_IDS. See EnsureInternalUser.
     */
    public function canSeeInternalTools(): bool
    {
        return $this->featureUserIds('services.internal.user_ids')->contains($this->id);
    }

    /**
     * TikTok stays behind the per-user `can_post` flag while the TikTok app
     * is still in sandbox (production review not passed).
     */
    public function canUseTikTok(): bool
    {
        return (bool) $this->can_post;
    }

    /**
     * Facebook Pages stay behind FACEBOOK_FEATURE_USER_IDS (plus the
     * `can_post` flag) until pages_manage_posts passes Meta App Review.
     */
    public function canUseFacebook(): bool
    {
        return (bool) $this->can_post
            && $this->featureUserIds('services.facebook.feature_user_ids')->contains($this->id);
    }

    /**
     * @return Collection<int, int>
     */
    private function featureUserIds(string $configKey)
    {
        return collect(explode(',', (string) config($configKey)))
            ->map(fn (string $id): string => trim($id))
            ->filter()
            ->map(fn (string $id): int => (int) $id);
    }

    /**
     * The plan key ('monthly', 'annual') of the user's active subscription,
     * or null when there is no active/trialing subscription.
     */
    public function activePlanKey(): ?string
    {
        return $this->subscriptions()->active()->value('type');
    }

    /**
     * Whether the user bought the launch-offer lifetime deal (one-time payment).
     */
    public function hasLifetimeAccess(): bool
    {
        return $this->lifetime_access_at !== null;
    }

    /**
     * Whether the user holds an unexpired weekly pass (one-time payment).
     */
    public function hasActivePass(): bool
    {
        return $this->pass_expires_at?->isFuture() ?? false;
    }

    /**
     * Whether the user redeemed a beta tester code that has not run out yet
     * (see BetaCodeRedeemer).
     */
    public function hasBetaAccess(): bool
    {
        return $this->beta_expires_at?->isFuture() ?? false;
    }

    /**
     * Whether the user may run the AI generator: lifetime purchase, an active
     * subscription, an unexpired weekly pass or an unexpired beta code.
     */
    public function hasPremiumAccess(): bool
    {
        return $this->hasLifetimeAccess()
            || $this->hasActivePass()
            || $this->hasBetaAccess()
            || $this->activePlanKey() !== null;
    }

    /**
     * Whether the user may bring their own Gemini key. BYOK is optional on every
     * plan: with a key, images are unlimited and spend no credits; without one,
     * each AI image spends 1 managed credit on the platform key.
     */
    public function byokEnabled(): bool
    {
        return true;
    }

    /**
     * The Gemini API key to use for image generation, or null when the user
     * has not connected one yet (managed credits are spent then).
     */
    public function byokGeminiKey(): ?string
    {
        $key = $this->gemini_api_key;

        return is_string($key) && $key !== '' ? $key : null;
    }

    /**
     * The Anthropic API key to use for agent turns, or null when the user
     * has not connected one yet (platform key + credits are used then).
     */
    public function byokAnthropicKey(): ?string
    {
        $key = $this->anthropic_api_key;

        return is_string($key) && $key !== '' ? $key : null;
    }

    public function hasCredits(): bool
    {
        return $this->credits > 0;
    }

    public function deductCredit(): bool
    {
        return (bool) static::where('id', $this->id)
            ->where('credits', '>', 0)
            ->decrement('credits');
    }

    public function addCredits(int $amount): void
    {
        static::where('id', $this->id)->increment('credits', $amount);
        $this->refresh();
    }

    /**
     * One-time managed image credits for the lifetime launch deal.
     */
    public function grantLifetimeCredits(): void
    {
        $this->addCredits(self::LIFETIME_WELCOME_CREDITS);
    }

    public function workspaces()
    {
        return $this->hasMany(Workspace::class, 'owner_id');
    }
}
