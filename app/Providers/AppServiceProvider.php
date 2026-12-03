<?php

namespace App\Providers;

use App\Listeners\HandleStripeWebhookForCredits;
use App\Listeners\HandleStripeWebhookForLifetime;
use App\Listeners\HandleStripeWebhookForWeeklyPass;
use App\Listeners\TrackStripePurchaseInMeta;
use App\Models\User;
use App\Services\Agent\AnthropicModelClient;
use App\Services\Agent\ModelClient;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\Date;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\ServiceProvider;
use Illuminate\Validation\Rules\Password;
use Laravel\Cashier\Events\WebhookReceived;
use Laravel\Passport\Passport;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        $this->app->bind(ModelClient::class, AnthropicModelClient::class);
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        $this->configureDefaults();
        Event::listen(WebhookReceived::class, HandleStripeWebhookForCredits::class);
        Event::listen(WebhookReceived::class, HandleStripeWebhookForLifetime::class);
        Event::listen(WebhookReceived::class, HandleStripeWebhookForWeeklyPass::class);
        Event::listen(WebhookReceived::class, TrackStripePurchaseInMeta::class);

        Gate::define('manage-blog', fn (User $user): bool => in_array(
            strtolower($user->email),
            config('services.blog.editor_emails', []),
            true,
        ));

        $this->configureOAuth();
    }

    /**
     * OAuth (Passport) only backs the MCP connectors of claude.ai and ChatGPT:
     * they register themselves at /oauth/register, the user approves them on
     * the Slidezz consent screen and they call /mcp with the issued token.
     */
    protected function configureOAuth(): void
    {
        Passport::authorizationView('mcp.authorize');
        Passport::tokensExpireIn(now()->addDays(30));
        Passport::refreshTokensExpireIn(now()->addDays(180));
    }

    /**
     * Configure default behaviors for production-ready applications.
     */
    protected function configureDefaults(): void
    {
        Date::use(CarbonImmutable::class);

        DB::prohibitDestructiveCommands(
            app()->isProduction(),
        );

        Password::defaults(fn (): ?Password => app()->isProduction()
            ? Password::min(8)
                ->mixedCase()
                ->letters()
                ->numbers()
                ->symbols()
                ->uncompromised()
            : null,
        );
    }
}
