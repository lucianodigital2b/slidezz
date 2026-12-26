<?php

use App\Http\Controllers\AgentController;
use App\Http\Controllers\AnalyticsController;
use App\Http\Controllers\AppScreenshotController;
use App\Http\Controllers\AutomationController;
use App\Http\Controllers\BetaCodeController;
use App\Http\Controllers\BlogController;
use App\Http\Controllers\BrollController;
use App\Http\Controllers\CarouselGenerationController;
use App\Http\Controllers\CarouselWizardController;
use App\Http\Controllers\CheckoutController;
use App\Http\Controllers\CommentReplyRuleController;
use App\Http\Controllers\CreditController;
use App\Http\Controllers\DashboardController;
use App\Http\Controllers\HookCsvController;
use App\Http\Controllers\LifetimeController;
use App\Http\Controllers\MediaLibraryController;
use App\Http\Controllers\MetaEventController;
use App\Http\Controllers\OnboardingController;
use App\Http\Controllers\ProfileAnalysisController;
use App\Http\Controllers\ReportController;
use App\Http\Controllers\ScheduleController;
use App\Http\Controllers\SlideProjectController;
use App\Http\Controllers\SlideshowGeneratorController;
use App\Http\Controllers\SlideTemplateController;
use App\Http\Controllers\SocialAccountController;
use App\Http\Controllers\TikTokDraftController;
use App\Http\Controllers\UgcCampaignController;
use App\Http\Controllers\VideoProjectController;
use App\Http\Controllers\VideoScriptController;
use App\Http\Controllers\VideoTemplateController;
use App\Http\Controllers\VideoUploadController;
use App\Http\Controllers\ViralBreakdownController;
use App\Http\Middleware\EnsureCanPost;
use App\Http\Middleware\EnsureInternalUser;
use App\Http\Middleware\EnsureOnboardingComplete;
use App\Http\Middleware\EnsurePremiumAccess;
use App\Http\Middleware\RedirectBasedOnCountry;
use App\Models\SlideProject;
use Illuminate\Support\Facades\Route;
use Laravel\Fortify\Features;

Route::inertia('/', 'LandingV2', [
    'canRegister' => Features::enabled(Features::registration()),
    'locale' => 'en',
    'meta' => [
        'title' => 'AI Instagram & TikTok Post Generator',
        'description' => 'Create Instagram and TikTok posts, carousels and videos with AI from a link, topic or idea. A week of posts ready in one afternoon.',
    ],
])->middleware(RedirectBasedOnCountry::class)->name('home');

Route::inertia('/br', 'LandingV2', [
    'canRegister' => Features::enabled(Features::registration()),
    'locale' => 'pt',
    'meta' => [
        'title' => 'IA para criar posts no Instagram e TikTok',
        'description' => 'Crie posts, carrosséis e vídeos pro Instagram e TikTok com IA a partir de um link, tema ou ideia. Uma semana de posts pronta numa tarde.',
    ],
])->name('home.br');

Route::inertia('/privacy-policy', 'Policy')->name('privacy-policy');
Route::inertia('/terms', 'Terms')->name('terms');

// Signed upload page for MCP-created videos. The link is handed to the user,
// so it lives outside the auth group and relies on the signed URL.
Route::get('video-upload/{videoProject}', [VideoUploadController::class, 'show'])
    ->middleware('signed')
    ->name('video-upload.show');
Route::post('video-upload/{videoProject}', [VideoUploadController::class, 'store'])
    ->middleware(['signed', 'throttle:10,1'])
    ->name('video-upload.store');
Route::get('broll-upload/{workspace}', [BrollController::class, 'uploadPage'])
    ->middleware('signed')
    ->name('broll-upload.show');
Route::post('broll-upload/{workspace}', [BrollController::class, 'uploadStore'])
    ->middleware(['signed', 'throttle:120,1'])
    ->name('broll-upload.store');

// SEO blog: plain Blade (full HTML for crawlers), written by the SEO agent via /api/blog.
Route::get('blog', [BlogController::class, 'index'])->name('blog.index');
Route::get('blog/preview/{blogPost}', [BlogController::class, 'preview'])->middleware('signed')->name('blog.preview');
// Markdown mirror (registered before blog/{slug} so the .md suffix is never swallowed by the slug route).
Route::get('blog/{slug}.md', [BlogController::class, 'markdown'])->where('slug', '[a-z0-9-]+')->name('blog.markdown');
Route::get('blog/{slug}', [BlogController::class, 'show'])->where('slug', '[a-z0-9-]+')->name('blog.show');
Route::get('sitemap.xml', [BlogController::class, 'sitemap'])->name('sitemap');

// Localized blog (pt-BR served under /pt). The {locale} segment is the URL prefix, mapped to the stored locale in the controller.
Route::get('{locale}/blog', [BlogController::class, 'index'])->where('locale', 'pt')->name('blog.index.localized');
Route::get('{locale}/blog/{slug}.md', [BlogController::class, 'markdown'])->where(['locale' => 'pt', 'slug' => '[a-z0-9-]+'])->name('blog.markdown.localized');
Route::get('{locale}/blog/{slug}', [BlogController::class, 'show'])->where(['locale' => 'pt', 'slug' => '[a-z0-9-]+'])->name('blog.show.localized');

// IndexNow verification file (served only when INDEXNOW_KEY is set; the length rule keeps robots.txt etc. out).
Route::get('{key}.txt', [BlogController::class, 'indexNowKey'])->where('key', '[A-Za-z0-9-]{8,}')->name('indexnow.key');

// Public how-to: creating a free Gemini API key on Google AI Studio (linked
// from the onboarding BYOK step and the integrations settings).
Route::inertia('/chave-gemini', 'GeminiKeyGuide')->name('gemini-key.guide');

// Meta Pixel browser events mirrored to the Conversions API (works for guests too).
Route::post('meta/event', [MetaEventController::class, 'store'])
    ->middleware('throttle:60,1')
    ->name('meta.event');

// Guest checkout: pick a plan on the landing page and create the account on
// Stripe Checkout itself, then provision it on the success redirect.
Route::post('checkout', [CheckoutController::class, 'create'])->name('checkout.create');
Route::get('checkout/success', [CheckoutController::class, 'success'])->name('checkout.success');

// Beta tester invite link: redeems for a logged-in user, or keeps the code in
// the session through signup/login (RedeemPendingBetaCode).
Route::get('beta/{code}', [BetaCodeController::class, 'link'])
    ->where('code', '[A-Za-z0-9-]{4,32}')
    ->middleware('throttle:30,1')
    ->name('beta.link');

Route::middleware(['auth', 'verified'])->group(function () {
    // Beta code typed on the paywall: before the premium gate on purpose.
    Route::post('beta/redeem', [BetaCodeController::class, 'redeem'])
        ->middleware('throttle:10,1')->name('beta.redeem');

    Route::get('onboarding', [OnboardingController::class, 'show'])->name('onboarding');
    Route::post('onboarding/profile', [OnboardingController::class, 'saveProfile'])->name('onboarding.profile');
    Route::post('onboarding/subscribe', [OnboardingController::class, 'subscribe'])->name('onboarding.subscribe');
    Route::post('onboarding/skip', [OnboardingController::class, 'skip'])->name('onboarding.skip');
    Route::get('onboarding/complete', [OnboardingController::class, 'complete'])->name('onboarding.complete');

    // "Aha" preview: brand-tailored carousels shown between the profile and the
    // plans step. Pre-payment (no premium gate), so throttled to curb abuse.
    Route::post('onboarding/preview/topics', [OnboardingController::class, 'previewTopics'])
        ->middleware('throttle:10,1')->name('onboarding.preview.topics');
    Route::post('onboarding/preview/deck', [OnboardingController::class, 'previewDeck'])
        ->middleware('throttle:12,1')->name('onboarding.preview.deck');
    Route::post('onboarding/preview/image', [OnboardingController::class, 'previewImage'])
        ->middleware('throttle:30,1')->name('onboarding.preview.image');
});

Route::middleware(['auth', 'verified', EnsureOnboardingComplete::class, EnsurePremiumAccess::class])->group(function () {
    Route::get('dashboard', [DashboardController::class, 'index'])->name('dashboard');

    // AI generator entry: "Ideias do dia" — picks brand-DNA ideas or a custom topic.
    Route::inertia('generate', 'Generate')->name('generate');

    Route::inertia('library', 'Library')->name('library');

    // TikTok photo carousels: Pinterest photo + TikTok Sans overlay, rendered server-side.
    Route::get('tiktok/create', [SlideshowGeneratorController::class, 'create'])->name('tiktok.create');
    Route::post('tiktok', [SlideshowGeneratorController::class, 'store'])
        ->middleware('throttle:20,1')
        ->name('tiktok.store');
    Route::get('tiktok/{contentProject}', [SlideshowGeneratorController::class, 'show'])->name('tiktok.show');
    Route::get('tiktok/{contentProject}/download', [SlideshowGeneratorController::class, 'download'])->name('tiktok.download');
    Route::delete('tiktok/{contentProject}', [SlideshowGeneratorController::class, 'destroy'])->name('tiktok.destroy');

    // Drafts sent to the creator's TikTok inbox (they add sound + caption and post from the app).
    // TikTok stays gated per user (can_post) until the TikTok app review passes.
    Route::middleware(EnsureCanPost::class.':tiktok')->group(function () {
        Route::middleware('throttle:20,1')->group(function () {
            Route::post('tiktok/{contentProject}/draft', [TikTokDraftController::class, 'contentProject'])->name('tiktok.draft');
            Route::post('slideshow-editor/{slideProject}/publish/tiktok', [TikTokDraftController::class, 'slideProject'])->name('slideshow-editor.publish.tiktok');
            Route::post('videos/{videoProject}/publish/tiktok', [TikTokDraftController::class, 'videoProject'])->name('videos.publish.tiktok');
        });
        Route::get('tiktok-drafts/{schedule}', [TikTokDraftController::class, 'status'])->name('tiktok-drafts.status');
    });

    // Automations only post TikTok drafts, so they share the TikTok gate.
    Route::middleware(EnsureCanPost::class.':tiktok')->group(function () {
        Route::get('automations', [AutomationController::class, 'index'])->name('automations');
        Route::post('automations', [AutomationController::class, 'store'])->name('automations.store');
        Route::put('automations/{automation}', [AutomationController::class, 'update'])->name('automations.update');
        Route::delete('automations/{automation}', [AutomationController::class, 'destroy'])->name('automations.destroy');
        Route::post('automations/{automation}/run', [AutomationController::class, 'runNow'])
            ->middleware('throttle:10,1')
            ->name('automations.run');
    });
    // Comment-to-DM rules on Instagram: testers only until Meta approves
    // instagram_business_manage_comments + instagram_business_manage_messages.
    Route::middleware(EnsureCanPost::class.':instagram-auto-reply')->group(function () {
        Route::get('auto-replies', [CommentReplyRuleController::class, 'index'])->name('auto-replies');
        Route::post('auto-replies', [CommentReplyRuleController::class, 'store'])->name('auto-replies.store');
        Route::put('auto-replies/{commentReplyRule}', [CommentReplyRuleController::class, 'update'])->name('auto-replies.update');
        Route::delete('auto-replies/{commentReplyRule}', [CommentReplyRuleController::class, 'destroy'])->name('auto-replies.destroy');
    });

    // B-roll library: internal only for now.
    Route::middleware(EnsureInternalUser::class)->group(function () {
        Route::get('broll', [BrollController::class, 'index'])->name('broll');
        Route::get('broll/list', [BrollController::class, 'list'])->name('broll.list');
        Route::post('broll', [BrollController::class, 'store'])->middleware('throttle:120,1')->name('broll.store');
        Route::patch('broll', [BrollController::class, 'move'])->name('broll.move');
        Route::patch('broll/rename', [BrollController::class, 'rename'])->name('broll.rename');
        Route::post('broll/sort', [BrollController::class, 'sort'])->middleware('throttle:5,1')->name('broll.sort');
        Route::delete('broll', [BrollController::class, 'destroy'])->name('broll.destroy');
        Route::post('videos/{videoProject}/broll/suggest', [BrollController::class, 'suggest'])
            ->middleware('throttle:10,1')
            ->name('videos.broll.suggest');
    });

    // Media library: internal only for now.
    Route::middleware(EnsureInternalUser::class)->group(function () {
        Route::get('media-library', [MediaLibraryController::class, 'index'])->name('media-library');
        Route::post('media-library', [MediaLibraryController::class, 'store'])->name('media-library.store');
        Route::post('media-library/import', [MediaLibraryController::class, 'import'])
            ->middleware('throttle:10,1')
            ->name('media-library.import');
        Route::delete('media-library/{mediaLibraryItem}', [MediaLibraryController::class, 'destroy'])->name('media-library.destroy');
    });

    Route::post('hooks/csv', [HookCsvController::class, 'store'])
        ->middleware('throttle:10,1')
        ->name('hooks.csv');

    Route::get('slideshow-editor', [SlideProjectController::class, 'index'])->name('slideshow-editor.index');
    Route::get('slideshow-editor/create', [SlideProjectController::class, 'create'])->name('slideshow-editor.create');
    Route::get('slideshow-editor/{slideProject}', [SlideProjectController::class, 'edit'])->name('slideshow-editor.edit');
    Route::post('slideshow-editor', [SlideProjectController::class, 'store'])->name('slideshow-editor.store');
    Route::put('slideshow-editor/{slideProject}', [SlideProjectController::class, 'update'])->name('slideshow-editor.update');
    Route::post('slideshow-editor/{slideProject}/duplicate', [SlideProjectController::class, 'duplicate'])->name('slideshow-editor.duplicate');

    Route::get('slide-templates', [SlideTemplateController::class, 'index'])->name('slide-templates.index');
    Route::post('slide-templates', [SlideTemplateController::class, 'store'])->name('slide-templates.store');
    Route::post('slide-templates/{slideTemplate}/use', [SlideTemplateController::class, 'use'])->name('slide-templates.use');
    Route::delete('slide-templates/{slideTemplate}', [SlideTemplateController::class, 'destroy'])->name('slide-templates.destroy');
    Route::post('slideshow-editor/{slideProject}/publish/instagram', [SlideProjectController::class, 'publishInstagram'])->middleware(EnsureCanPost::class)->name('slideshow-editor.publish.instagram');
    Route::post('slideshow-editor/{slideProject}/publish/facebook', [SlideProjectController::class, 'publishFacebook'])->middleware(EnsureCanPost::class)->name('slideshow-editor.publish.facebook');
    Route::delete('slideshow-editor/{slideProject}', [SlideProjectController::class, 'destroy'])->name('slideshow-editor.destroy');

    // Videos: a clip timeline previewed with @remotion/player, rendered to MP4 by a queued Remotion job.
    Route::get('videos', [VideoProjectController::class, 'index'])->name('videos.index');
    Route::get('video-templates', [VideoTemplateController::class, 'index'])->name('video-templates.index');
    Route::delete('video-templates/{videoTemplate}', [VideoTemplateController::class, 'destroy'])->name('video-templates.destroy');
    Route::post('videos', [VideoProjectController::class, 'store'])->name('videos.store');
    Route::post('videos/{videoProject}/save-template', [VideoTemplateController::class, 'storeFromVideo'])->name('videos.save-template');
    Route::post('slideshow-editor/{slideProject}/video', [VideoProjectController::class, 'storeFromSlides'])->name('slideshow-editor.video');
    Route::post('videos/auto-edit', [VideoProjectController::class, 'autoEdit'])
        ->middleware('throttle:10,1')
        ->name('videos.auto-edit');
    Route::get('videos/{videoProject}/auto-edit/status', [VideoProjectController::class, 'autoEditStatus'])->name('videos.auto-edit.status');
    Route::post('videos/{videoProject}/auto-edit/retry', [VideoProjectController::class, 'reAutoEdit'])->name('videos.auto-edit.retry');
    Route::get('videos/{videoProject}', [VideoProjectController::class, 'edit'])->name('videos.edit');
    Route::put('videos/{videoProject}', [VideoProjectController::class, 'update'])->name('videos.update');
    Route::post('videos/{videoProject}/media', [VideoProjectController::class, 'media'])
        ->middleware('throttle:60,1')
        ->name('videos.media');
    Route::post('videos/{videoProject}/render', [VideoProjectController::class, 'render'])
        ->middleware('throttle:10,1')
        ->name('videos.render');
    Route::get('videos/{videoProject}/status', [VideoProjectController::class, 'status'])->name('videos.status');
    Route::get('videos/{videoProject}/download', [VideoProjectController::class, 'download'])->name('videos.download');
    Route::delete('videos/{videoProject}', [VideoProjectController::class, 'destroy'])->name('videos.destroy');

    // Video scripts: talking-head scripts from a topic, a viral reference video or an article.
    Route::get('video-scripts', [VideoScriptController::class, 'index'])->name('video-scripts.index');
    Route::post('video-scripts', [VideoScriptController::class, 'store'])
        ->middleware('throttle:10,1')
        ->name('video-scripts.store');
    Route::get('video-scripts/{videoScript}', [VideoScriptController::class, 'show'])->name('video-scripts.show');
    Route::delete('video-scripts/{videoScript}', [VideoScriptController::class, 'destroy'])->name('video-scripts.destroy');

    // Viral breakdowns: a TikTok video dissected into a carousel of 4:5 MP4 slides (Remotion).
    Route::get('breakdowns', [ViralBreakdownController::class, 'index'])->name('breakdowns.index');
    Route::post('breakdowns', [ViralBreakdownController::class, 'store'])
        ->middleware('throttle:10,1')
        ->name('breakdowns.store');
    Route::get('breakdowns/{viralBreakdown}', [ViralBreakdownController::class, 'show'])->name('breakdowns.show');
    Route::get('breakdowns/{viralBreakdown}/download', [ViralBreakdownController::class, 'download'])->name('breakdowns.download');
    Route::delete('breakdowns/{viralBreakdown}', [ViralBreakdownController::class, 'destroy'])->name('breakdowns.destroy');

    // Profile analysis: reads the creator's published posts and says what works and what is missing.
    Route::get('profile-analysis', [ProfileAnalysisController::class, 'index'])->name('profile-analysis.index');
    Route::post('profile-analysis', [ProfileAnalysisController::class, 'store'])
        ->middleware('throttle:10,1')
        ->name('profile-analysis.store');
    Route::get('profile-analysis/{profileAnalysis}', [ProfileAnalysisController::class, 'show'])->name('profile-analysis.show');
    Route::delete('profile-analysis/{profileAnalysis}', [ProfileAnalysisController::class, 'destroy'])->name('profile-analysis.destroy');

    Route::inertia('image-collections', 'ImageCollections')->name('image-collections');
    Route::inertia('database', 'Database')->name('database');

    // Agent: converse with Slidezz, inspect TikTok posts, rebuild them, and request publishing.
    Route::get('agent', [AgentController::class, 'index'])->name('agent.index');
    Route::post('agent', [AgentController::class, 'store'])->name('agent.store');
    Route::post('agent/publish-requests/{agentPublishRequest}/confirm', [AgentController::class, 'confirmPublish'])->middleware(EnsureCanPost::class)->name('agent.publish.confirm');
    Route::post('agent/publish-requests/{agentPublishRequest}/cancel', [AgentController::class, 'cancelPublish'])->name('agent.publish.cancel');
    Route::get('agent/{agentConversation}', [AgentController::class, 'show'])->name('agent.show');
    Route::post('agent/{agentConversation}/messages', [AgentController::class, 'sendMessage'])->name('agent.messages.store');
    Route::get('agent/{agentConversation}/state', [AgentController::class, 'state'])->name('agent.state');

    Route::middleware(EnsureCanPost::class)->group(function () {
        Route::get('schedule', [ScheduleController::class, 'index'])->name('schedule');
        Route::post('schedule', [ScheduleController::class, 'store'])->name('schedule.store');
        Route::post('schedule/bulk', [ScheduleController::class, 'bulk'])->name('schedule.bulk');
        Route::patch('schedule/{schedule}', [ScheduleController::class, 'update'])->name('schedule.update');
        Route::post('schedule/{schedule}/duplicate', [ScheduleController::class, 'duplicate'])->name('schedule.duplicate');
        Route::delete('schedule/{schedule}', [ScheduleController::class, 'destroy'])->name('schedule.destroy');
    });

    Route::redirect('social-accounts', '/settings/profile');
    Route::middleware(EnsureCanPost::class)->group(function () {
        Route::get('social-accounts/facebook/pages', [SocialAccountController::class, 'facebookPages'])->name('social-accounts.facebook.pages');
        Route::post('social-accounts/facebook/pages', [SocialAccountController::class, 'saveFacebookPages'])->name('social-accounts.facebook.pages.save');
        Route::get('social-accounts/{provider}/connect', [SocialAccountController::class, 'connect'])->name('social-accounts.connect');
        Route::get('social-accounts/{provider}/callback', [SocialAccountController::class, 'callback'])->name('social-accounts.callback');
        // Alias matching the redirect URIs registered in the TikTok Developer Portal
        Route::get('{provider}/callback', [SocialAccountController::class, 'callback']);
        Route::delete('social-accounts/{socialAccount}', [SocialAccountController::class, 'destroy'])->name('social-accounts.destroy');
    });

    Route::middleware(EnsureCanPost::class)->group(function () {
        // Internal until the Meta insights permissions pass App Review.
        Route::middleware(EnsureInternalUser::class)->group(function () {
            Route::get('analytics', [AnalyticsController::class, 'index'])->name('analytics');
            Route::post('analytics/sync', [AnalyticsController::class, 'sync'])->name('analytics.sync');

            // Metricool-style client reports: on-screen preview + white-label PDF.
            Route::get('reports', [ReportController::class, 'index'])->name('reports');
            Route::get('reports/pdf', [ReportController::class, 'pdf'])->name('reports.pdf');
        });
    });

    // Beta tester codes: create and track who redeemed them. Internal tool.
    Route::middleware(EnsureInternalUser::class)->group(function () {
        Route::get('beta-codes', [BetaCodeController::class, 'index'])->name('beta-codes.index');
        Route::post('beta-codes', [BetaCodeController::class, 'store'])->name('beta-codes.store');
        Route::patch('beta-codes/{betaCode}/toggle', [BetaCodeController::class, 'toggle'])->name('beta-codes.toggle');
    });

    // UGC campaign tracker: public-link video tracking, creator payouts, charts. Internal tool.
    Route::middleware(EnsureInternalUser::class)->group(function () {
        Route::get('ugc', [UgcCampaignController::class, 'index'])->name('ugc.index');
        Route::post('ugc', [UgcCampaignController::class, 'store'])->name('ugc.store');
        Route::get('ugc/{campaign}', [UgcCampaignController::class, 'show'])->name('ugc.show');
        Route::put('ugc/{campaign}', [UgcCampaignController::class, 'update'])->name('ugc.update');
        Route::delete('ugc/{campaign}', [UgcCampaignController::class, 'destroy'])->name('ugc.destroy');
        Route::post('ugc/{campaign}/videos', [UgcCampaignController::class, 'addVideo'])
            ->middleware('throttle:30,1')->name('ugc.videos.add');
        Route::post('ugc/videos/{video}/sync', [UgcCampaignController::class, 'syncVideo'])
            ->middleware('throttle:60,1')->name('ugc.videos.sync');
        Route::patch('ugc/videos/{video}', [UgcCampaignController::class, 'updateVideo'])->name('ugc.videos.update');
        Route::delete('ugc/videos/{video}', [UgcCampaignController::class, 'destroyVideo'])->name('ugc.videos.destroy');
        Route::post('ugc/creators', [UgcCampaignController::class, 'storeCreator'])->name('ugc.creators.store');
        Route::post('ugc/{campaign}/payouts', [UgcCampaignController::class, 'payCreator'])->name('ugc.payouts.pay');
    });

    Route::post('credits/purchase', [CreditController::class, 'purchase'])->name('credits.purchase');
    Route::post('lifetime/purchase', [LifetimeController::class, 'purchase'])->name('lifetime.purchase');

    Route::post('carousel/generate', [CarouselGenerationController::class, 'generate'])->name('carousel.generate');
    Route::post('carousel/generate-image', [CarouselGenerationController::class, 'generateImage'])->name('carousel.generate-image');

    // App Store / Google Play screenshot mode (internal tool). Captions and
    // translate stay open: the editor uses them on store-format projects.
    Route::middleware(EnsureInternalUser::class)->group(function () {
        Route::get('app-screenshots/create', [AppScreenshotController::class, 'create'])->name('app-screenshots.create');
        Route::post('app-screenshots', [AppScreenshotController::class, 'store'])->name('app-screenshots.store');
    });
    Route::post('app-screenshots/captions', [AppScreenshotController::class, 'captions'])
        ->middleware('throttle:20,1')
        ->name('app-screenshots.captions');
    // One request per locale, so a "translate every locale" run fires a burst.
    Route::post('app-screenshots/translate', [AppScreenshotController::class, 'translate'])
        ->middleware('throttle:60,1')
        ->name('app-screenshots.translate');

    Route::get('carousel/create', [CarouselWizardController::class, 'create'])->name('carousel.create');
    // "Ideias do dia": cached daily, but ?refresh=1 forces a fresh LLM call — throttle
    // per user so the regenerate button can't be spammed into a pile of LLM requests.
    Route::get('carousel/ideas', [CarouselWizardController::class, 'ideas'])
        ->middleware('throttle:10,1')
        ->name('carousel.ideas');
    Route::post('carousel/extract-url', [CarouselWizardController::class, 'extractUrl'])->name('carousel.extract-url');
    Route::post('carousel/save-config', [CarouselWizardController::class, 'saveConfig'])->name('carousel.save-config');
    Route::post('carousel', [CarouselWizardController::class, 'store'])->name('carousel.store');

    if (app()->isLocal()) {
        Route::get('dev/test-wizard/{slideProject}', function (SlideProject $slideProject) {
            return redirect()
                ->route('slideshow-editor.edit', $slideProject)
                ->with('wizardTopic', "AI\'s Economics Don't Make Sense")
                ->with('wizardTemplate', 'dark-cards')
                ->with('wizardSlideCount', 5)
                ->with('wizardImageMode', 'alternate')
                ->with('wizardWordHighlight', true);
        })->name('dev.test-wizard');

        // Competitor-style carousel: cinematic, subject-accurate Gemini photos
        // (full-bleed background), bold pop-magazine ALL CAPS typography, and a
        // single gradient-highlighted word with curiosity-gap hooks.
        Route::get('dev/test-wizard-competitor/{slideProject}', function (SlideProject $slideProject) {
            return redirect()
                ->route('slideshow-editor.edit', $slideProject)
                ->with('wizardTopic', 'Neymar vai jogar a Copa de 2026?')
                // ->with('wizardStyle', 'high-energy, pop-culture, attention-grabbing voice. Hook archetype: authoritative prophecy fulfilled hook, revelation that surprises everyone.')
                ->with('wizardTemplate', 'pop-magazine')
                ->with('wizardSlideCount', 5)
                ->with('wizardImageMode', 'background')
                ->with('wizardWordHighlight', true);
        })->name('dev.test-wizard-competitor');

        // Twitter/X-style thread: white background, profile header (avatar, name,
        // verified badge, @handle), tweet body copy, and a media card — rendered
        // with the Chirp-like Albert Sans typeface.
        Route::get('dev/test-wizard-twitter/{slideProject}', function (SlideProject $slideProject) {
            return redirect()
                ->route('slideshow-editor.edit', $slideProject)
                ->with('wizardTopic', 'Mandei meu SaaS pra um amigo e ele achou 5 erros que explicam por que eu tinha zero vendas')
                ->with('wizardStyle', 'direct, first-person founder voice, like a viral Twitter/X thread. Hook archetype: personal confession that reveals a costly mistake.')
                ->with('wizardTemplate', 'twitter-x')
                ->with('wizardSlideCount', 5)
                ->with('wizardImageMode', 'none')
                ->with('wizardWordHighlight', false);
        })->name('dev.test-wizard-twitter');

        // Ticket-style deck: aesthetic Fraunces serif on a die-cut ticket shape over a
        // black canvas. Cover ticket uses the workspace brand color; inner tickets are
        // white, with corner chrome (deck title, number, handle) and the workspace logo.
        Route::get('dev/test-wizard-ticket/{slideProject}', function (SlideProject $slideProject) {
            return redirect()
                ->route('slideshow-editor.edit', $slideProject)
                ->with('wizardTopic', 'Como construímos um produto real sem escrever código')
                ->with('wizardTemplate', 'ticket')
                ->with('wizardSlideCount', 5)
                ->with('wizardImageMode', 'none')
                ->with('wizardWordHighlight', false);
        })->name('dev.test-wizard-ticket');
    }
});

require __DIR__.'/settings.php';
