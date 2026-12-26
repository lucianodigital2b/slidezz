<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Third Party Services
    |--------------------------------------------------------------------------
    |
    | This file is for storing the credentials for third party services such
    | as Mailgun, Postmark, AWS and more. This file provides the de facto
    | location for this type of information, allowing packages to have
    | a conventional file to locate the various service credentials.
    |
    */

    'postmark' => [
        'key' => env('POSTMARK_API_KEY'),
    ],

    'resend' => [
        'key' => env('RESEND_API_KEY'),
    ],

    'ses' => [
        'key' => env('AWS_ACCESS_KEY_ID'),
        'secret' => env('AWS_SECRET_ACCESS_KEY'),
        'region' => env('AWS_DEFAULT_REGION', 'us-east-1'),
    ],

    'slack' => [
        'notifications' => [
            'bot_user_oauth_token' => env('SLACK_BOT_USER_OAUTH_TOKEN'),
            'channel' => env('SLACK_BOT_USER_DEFAULT_CHANNEL'),
        ],
    ],

    'instagram' => [
        'client_id' => env('INSTAGRAM_CLIENT_ID'),
        'client_secret' => env('INSTAGRAM_CLIENT_SECRET'),
        'redirect' => env('INSTAGRAM_REDIRECT_URI', '/social-accounts/instagram/callback'),
        // Comma-separated user IDs allowed to see/use the Instagram integration
        // while it is gated for Meta App Review (empty = nobody).
        'feature_user_ids' => env('INSTAGRAM_FEATURE_USER_IDS', ''),
        // Token echoed back on the Meta webhook subscription handshake. The POST
        // deliveries are signed with `client_secret` (the Meta app secret).
        'webhook_verify_token' => env('INSTAGRAM_WEBHOOK_VERIFY_TOKEN'),
    ],

    // Comma-separated user IDs that see internal tools (Analytics, UGC campaigns,
    // store screenshots) hidden from the public. Falls back to the Instagram
    // feature list, which already holds the team's ids.
    'internal' => [
        'user_ids' => env('INTERNAL_USER_IDS', env('INSTAGRAM_FEATURE_USER_IDS', '')),
    ],

    // Facebook Login for Business (Pages). Uses the Meta app id/secret, not the
    // Instagram app id above.
    'facebook' => [
        'client_id' => env('FACEBOOK_CLIENT_ID'),
        'client_secret' => env('FACEBOOK_CLIENT_SECRET'),
        'redirect' => env('FACEBOOK_REDIRECT_URI', '/social-accounts/facebook/callback'),
        // Facebook Login for Business configuration (pages_show_list,
        // pages_read_engagement, pages_manage_posts with a user access token).
        'config_id' => env('FACEBOOK_CONFIG_ID'),
        // Comma-separated user IDs allowed to use Facebook Pages while
        // pages_manage_posts is pending Meta App Review (empty = nobody).
        'feature_user_ids' => env('FACEBOOK_FEATURE_USER_IDS', ''),
    ],

    'tiktok' => [
        'client_id' => env('TIKTOK_CLIENT_ID'),
        'client_secret' => env('TIKTOK_CLIENT_SECRET'),
        'redirect' => env('TIKTOK_REDIRECT_URI', '/tiktok/callback'),
        'webhook_secret' => env('TIKTOK_WEBHOOK_SECRET'),
    ],

    'openai' => [
        'api_key' => env('OPENAI_API_KEY'),
    ],

    'paywall' => [
        // Hard paywall (Dalea-style): without a plan, /dashboard shows a fake
        // dashboard behind a modal that cannot be closed and every other app page
        // redirects there. HARD_PAYWALL=false brings back the soft paywall.
        'hard' => (bool) env('HARD_PAYWALL', true),
    ],

    'apimart' => [
        'api_key' => env('APIMART_API_KEY'),
        'seedream_model' => env('APIMART_SEEDREAM_MODEL', 'seedream-4.0'),
    ],

    'fal' => [
        'key' => env('FAL_KEY'),
        'seedream_endpoint' => env('FAL_SEEDREAM_ENDPOINT', 'fal-ai/bytedance/seedream/v4/text-to-image'),
    ],

    'unsplash' => [
        'access_key' => env('UNSPLASH_ACCESS_KEY'),
    ],

    'pinterest' => [
        // Pinterest has no public search API; the slideshow generator calls the same
        // JSON resource the website uses, which rejects requests without a browser UA.
        'user_agent' => env('PINTEREST_USER_AGENT', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'),
    ],

    'carousel_image' => [
        // Image generation driver for the platform key: 'seedream' (Seedream 4.0 via
        // APIMart, falling back to fal), 'gemini' (gemini-2.5-flash-image), 'openai'
        // (gpt-image-1), or 'unsplash' (free stock search). BYOK always uses Gemini.
        'driver' => env('CAROUSEL_IMAGE_DRIVER', 'gemini'),
        // Seedream providers in order, and the time budget for one image (a web
        // request must finish inside the server's 60 s limit).
        'seedream_providers' => env('SEEDREAM_PROVIDERS', 'apimart,fal'),
        'seedream_budget_seconds' => (int) env('SEEDREAM_BUDGET_SECONDS', 50),
        'seedream_fallback_reserve_seconds' => (int) env('SEEDREAM_FALLBACK_RESERVE_SECONDS', 20),
        // Kill-switch: cover the onboarding "aha" preview images on the platform key
        // when the user hasn't connected their own Gemini key yet. Treated as marketing
        // spend (CAC) and capped once per user. Off by default.
        'onboarding_preview' => env('ONBOARDING_PREVIEW_IMAGES', false),
    ],

    'deepseek' => [
        'api_key' => env('DEEPSEEK_API_KEY'),
        // The agent runs on DeepSeek's Anthropic-compatible endpoint when there
        // is no platform Anthropic key and the user has no BYOK key.
        'anthropic_base_url' => env('DEEPSEEK_ANTHROPIC_BASE_URL', 'https://api.deepseek.com/anthropic'),
        'agent_model' => env('DEEPSEEK_AGENT_MODEL', 'deepseek-v4-pro'),
    ],

    'gemini' => [
        'api_key' => env('GEMINI_API_KEY'),
    ],

    'anthropic' => [
        'key' => env('ANTHROPIC_API_KEY'),
        'agent_model' => env('ANTHROPIC_AGENT_MODEL', 'claude-opus-5-5'),
    ],

    'elevenlabs' => [
        'api_key' => env('ELEVENLABS_API_KEY'),
        'voice_id' => env('ELEVENLABS_VOICE_ID'),
    ],

    'groq' => [
        'api_key' => env('GROQ_API_KEY'),
        'transcription_model' => env('GROQ_TRANSCRIPTION_MODEL', 'whisper-large-v3-turbo'),
        // Describes contact sheets for the viral breakdown (App\Services\Video\FrameDescriber).
        'vision_model' => env('GROQ_VISION_MODEL', 'qwen/qwen3.8-27b'),
    ],

    'ffmpeg' => [
        // Renders still-image slideshows (App\Services\Rendering\SlideVideoRenderer).
        'binary' => env('FFMPEG_BINARY', 'ffmpeg'),
        'timeout' => (int) env('FFMPEG_TIMEOUT', 600),
    ],

    'remotion' => [
        // Node binary that runs resources/js/remotion/render.mjs.
        'node_binary' => env('REMOTION_NODE_BINARY', 'node'),
        // Prebuilt composition bundle (`npm run remotion:bundle`). Unset, every render
        // bundles from source — fine locally, a ~15s tax per render in production.
        'bundle_path' => env('REMOTION_BUNDLE_PATH'),
        // Chrome tabs rendering frames in parallel; null lets Remotion pick from the CPU count.
        'concurrency' => env('REMOTION_CONCURRENCY'),
        'timeout' => (int) env('REMOTION_TIMEOUT', 1500),
        // Queue used by video jobs (AutoEditRecording, RenderVideo, RenderVideoPreviews).
        'queue' => env('VIDEO_QUEUE', 'default'),
    ],

    'broll' => [
        // Sorting a big library must not hold up someone's render: its own queue, served last.
        'queue' => env('BROLL_QUEUE', env('VIDEO_QUEUE', 'default')),
        'max_clips' => (int) env('BROLL_MAX_CLIPS', 500),
        'max_bytes' => (int) env('BROLL_MAX_BYTES', 5 * 1024 ** 3),
        'max_seconds' => 180,
        'max_upload_kb' => 204800,
    ],

    'matte' => [
        'python' => env('MATTE_PYTHON'),
        'model' => env('MATTE_MODEL'),
        'timeout' => (int) env('MATTE_TIMEOUT', 1500),
        'max_seconds' => (int) env('MATTE_MAX_SECONDS', 180),
    ],

    'meta' => [
        // Browser Pixel id (also used by the Conversions API endpoint).
        'pixel_id' => env('META_PIXEL_ID'),
        // Conversions API system-user access token.
        'capi_token' => env('META_CAPI_TOKEN'),
        // Optional: set while validating events in Events Manager > Test events.
        'test_event_code' => env('META_TEST_EVENT_CODE'),
        'graph_version' => env('META_GRAPH_VERSION', 'v21.0'),
    ],

    'blog' => [
        // Accounts allowed to use /api/blog (comma-separated BLOG_EDITOR_EMAILS).
        'editor_emails' => array_values(array_filter(array_map(
            fn (string $email): string => strtolower(trim($email)),
            explode(',', (string) env('BLOG_EDITOR_EMAILS', '')),
        ))),
    ],

    'indexnow' => [
        // IndexNow key (Bing + Brave instant indexing). The verification file is served
        // at /{key}.txt. Empty = IndexNow disabled (no ping on publish).
        'key' => env('INDEXNOW_KEY'),
    ],

];
