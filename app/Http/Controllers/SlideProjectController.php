<?php

namespace App\Http\Controllers;

use App\Enums\ScheduleStatus;
use App\Models\Asset;
use App\Models\ContentProject;
use App\Models\Schedule;
use App\Models\SlideProject;
use App\Models\SocialAccount;
use App\Models\Workspace;
use App\Services\Social\SocialPublisherFactory;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response as HttpResponse;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Response;

class SlideProjectController extends Controller
{
    /**
     * Design formats a project can be saved in: the two social formats plus the
     * App Store / Google Play screenshot canvases.
     */
    private const FORMATS = 'post,stories,appstore,appstore_ipad,playstore';

    public function index(Request $request): Response
    {
        $workspace = Workspace::where('owner_id', $request->user()->id)->first();

        $projects = $workspace
            ? SlideProject::where('workspace_id', $workspace->id)
                ->latest()
                ->paginate(12)
                ->through(fn (SlideProject $p) => [
                    'id' => $p->id,
                    'title' => $p->title,
                    'format' => $p->format,
                    'template' => $p->template,
                    'prompt' => $p->prompt,
                    'slide_count' => count($p->slides ?? []),
                    'cover_color' => data_get($p->slides, '0.background', '#1a1a1a'),
                    // The full first slide so the grid renders a real thumbnail (like the dashboard).
                    'first_slide' => data_get($p->slides, '0'),
                    'created_at' => $p->created_at->diffForHumans(),
                ])
            : collect()->paginate(12);

        return Inertia::render('SlideshowsIndex', [
            'projects' => $projects,
        ]);
    }

    public function create(Request $request): Response
    {
        $workspace = Workspace::where('owner_id', $request->user()->id)->first();
        $instagramAccounts = $workspace
            ? SocialAccount::where('workspace_id', $workspace->id)
                ->where('provider', 'instagram')
                ->get(['id', 'provider', 'handle', 'avatar', 'expires_at'])
            : collect();

        return Inertia::render('SlideEditor', [
            'slideProject' => null,
            'instagramAccounts' => $instagramAccounts,
            'facebookAccounts' => $this->facebookAccounts($request, $workspace),
            'tiktokAccounts' => $this->tiktokAccounts($workspace),
            'brand' => $this->brandProfile($workspace),
        ]);
    }

    public function edit(Request $request, SlideProject $slideProject): Response
    {
        $this->authorizeWorkspace($request, $slideProject);

        $workspace = Workspace::where('owner_id', $request->user()->id)->first();
        $instagramAccounts = $workspace
            ? SocialAccount::where('workspace_id', $workspace->id)
                ->where('provider', 'instagram')
                ->get(['id', 'provider', 'handle', 'avatar', 'expires_at'])
            : collect();

        $wizardConfig = session('wizardTopic') ? [
            'topic' => session('wizardTopic'),
            'style' => session('wizardStyle'),
            'template' => session('wizardTemplate'),
            'slideCount' => session('wizardSlideCount', 3),
            'imageMode' => session('wizardImageMode', 'background'),
            'imageStyle' => session('wizardImageStyle', ''),
            'wordHighlight' => session('wizardWordHighlight', true),
            'language' => session('wizardLanguage', 'Portuguese (Brazil)'),
            'saveAsTemplate' => session('wizardSaveAsTemplate', false),
        ] : null;

        return Inertia::render('SlideEditor', [
            'slideProject' => $slideProject->only('id', 'title', 'caption', 'format', 'slides', 'localizations'),
            'wizardConfig' => $wizardConfig,
            'screenshotConfig' => session('screenshotConfig'),
            'instagramAccounts' => $instagramAccounts,
            'facebookAccounts' => $this->facebookAccounts($request, $workspace),
            'tiktokAccounts' => $this->tiktokAccounts($workspace),
            'brand' => $this->brandProfile($workspace),
        ]);
    }

    /**
     * The workspace's brand identity used by templates (e.g. the Ticket template's
     * hero color and corner logo): the onboarding palette primary (falling back to
     * the legacy brand_color column), the palette accent used to theme generic
     * templates, and a public URL for the uploaded logo.
     *
     * @return array{color: ?string, accent: ?string, logoUrl: ?string}
     */
    private function brandProfile(?Workspace $workspace): array
    {
        if (! $workspace) {
            return ['color' => null, 'accent' => null, 'logoUrl' => null];
        }

        $logoPath = $workspace->logo_path ?? data_get($workspace->profile, 'logo_path');
        $primary = data_get($workspace->profile, 'palette.primary') ?? $workspace->brand_color;

        return [
            'color' => $primary,
            'accent' => data_get($workspace->profile, 'palette.accent') ?? $primary,
            'logoUrl' => $logoPath ? Storage::disk('public')->url($logoPath) : null,
        ];
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'title' => ['required', 'string', 'max:255'],
            'caption' => ['nullable', 'string', 'max:2200'],
            'format' => ['required', 'string', 'in:'.self::FORMATS],
            'slides' => ['required', 'array'],
            'localizations' => ['nullable', 'array'],
        ]);

        $workspace = Workspace::where('owner_id', $request->user()->id)->firstOrFail();

        $project = SlideProject::create([
            'workspace_id' => $workspace->id,
            'title' => $validated['title'],
            'caption' => $validated['caption'] ?? '',
            'format' => $validated['format'],
            'slides' => $validated['slides'],
            'localizations' => $validated['localizations'] ?? null,
        ]);

        return response()->json(['id' => $project->id]);
    }

    public function update(Request $request, SlideProject $slideProject): JsonResponse
    {
        $this->authorizeWorkspace($request, $slideProject);

        $validated = $request->validate([
            'title' => ['required', 'string', 'max:255'],
            'caption' => ['nullable', 'string', 'max:2200'],
            'format' => ['required', 'string', 'in:'.self::FORMATS],
            'slides' => ['required', 'array'],
            'localizations' => ['nullable', 'array'],
        ]);

        $slideProject->update($validated);

        return response()->json(['id' => $slideProject->id]);
    }

    public function duplicate(Request $request, SlideProject $slideProject): JsonResponse
    {
        $this->authorizeWorkspace($request, $slideProject);

        $copy = $slideProject->replicate();
        $copy->title = $slideProject->title.' (cópia)';
        $copy->save();

        return response()->json(['id' => $copy->id]);
    }

    public function publishInstagram(Request $request, SlideProject $slideProject): JsonResponse
    {
        abort_unless($request->user()->canUseInstagram(), 403);

        return $this->publishSlides($request, $slideProject, 'instagram');
    }

    /**
     * Publishes (or schedules) the slides to a Facebook Page the user connected:
     * one image becomes a photo post, 2 to 10 a multi-photo post.
     */
    public function publishFacebook(Request $request, SlideProject $slideProject): JsonResponse
    {
        abort_unless($request->user()->canUseFacebook(), 403);

        return $this->publishSlides($request, $slideProject, 'facebook');
    }

    /**
     * Stores the exported slides, then publishes them now or schedules them on
     * the chosen account of $provider (instagram or facebook).
     */
    private function publishSlides(Request $request, SlideProject $slideProject, string $provider): JsonResponse
    {
        $this->authorizeWorkspace($request, $slideProject);

        $validated = $request->validate([
            'social_account_id' => ['required', 'integer'],
            'caption' => ['nullable', 'string', $provider === 'facebook' ? 'max:63206' : 'max:2200'],
            'publish_at' => ['nullable', 'date', 'after_or_equal:now'],
            'images' => ['required', 'array', $provider === 'facebook' ? 'min:1' : 'min:2', 'max:10'],
            'images.*' => ['required', 'file', 'mimes:jpg,jpeg', 'max:10240'],
        ]);

        $workspace = Workspace::where('owner_id', $request->user()->id)->firstOrFail();

        $socialAccount = SocialAccount::where('workspace_id', $workspace->id)
            ->where('provider', $provider)
            ->findOrFail($validated['social_account_id']);

        $imageUrls = [];
        $disk = env('MEDIA_DISK', 'public');

        foreach ($validated['images'] as $file) {
            $path = $file->storePubliclyAs(
                "{$provider}/slide-projects/{$workspace->id}/{$slideProject->id}",
                Str::uuid().'.jpg',
                ['disk' => $disk]
            );

            if ($path === false) {
                throw new \Exception("Failed to upload image to disk: {$disk}. Check your filesystem configuration and credentials.");
            }

            $publicPath = Storage::disk($disk)->url($path);
            $fullUrl = url($publicPath);

            $imageUrls[] = $fullUrl;

            Asset::create([
                'workspace_id' => $workspace->id,
                'type' => 'image',
                'url' => $imageUrls[count($imageUrls) - 1],
                'metadata' => [
                    'source' => 'slide_project',
                    'slide_project_id' => $slideProject->id,
                ],
            ]);
        }

        $contentProject = ContentProject::create([
            'workspace_id' => $workspace->id,
            'title' => $slideProject->title,
            // One slide on a Facebook Page is a plain photo post.
            'type' => count($imageUrls) === 1 ? 'image' : 'carousel',
            'status' => 'ready',
            'script_data' => [
                'caption' => $validated['caption'] ?? '',
                'image_urls' => $imageUrls,
                'image_url' => $imageUrls[0],
            ],
        ]);

        $publishAt = empty($validated['publish_at']) ? null : Carbon::parse($validated['publish_at'])->utc();
        $isScheduled = $publishAt && $publishAt->isFuture();

        $schedule = Schedule::create([
            'content_project_id' => $contentProject->id,
            'social_account_id' => $socialAccount->id,
            'publish_at' => $publishAt ?? now(),
            'status' => $isScheduled ? ScheduleStatus::Pending : ScheduleStatus::Publishing,
        ]);

        if ($isScheduled) {
            return response()->json([
                'schedule_id' => $schedule->id,
                'message' => 'Post scheduled successfully.',
            ]);
        }

        Log::info('Slide images being sent:', ['provider' => $provider, 'urls' => $imageUrls]);

        try {
            $publisher = SocialPublisherFactory::make($provider);
            $platformPostId = $publisher->publish($contentProject, $schedule);

            $schedule->update([
                'status' => ScheduleStatus::Published,
                'platform_post_id' => $platformPostId,
            ]);
        } catch (\Throwable $th) {
            $schedule->update([
                'status' => ScheduleStatus::Failed,
                'error_log' => $th->getMessage(),
            ]);

            return response()->json([
                'message' => $th->getMessage(),
                'image_urls' => $imageUrls,
                'debug_info' => 'Ensure the URLs are publicly accessible. If using a local environment without a public disk, the network cannot download the images.',
            ], 422);
        }

        return response()->json([
            'schedule_id' => $schedule->id,
            'platform_post_id' => $schedule->platform_post_id,
            'message' => $provider === 'facebook' ? 'Posted to Facebook.' : 'Posted to Instagram.',
        ]);
    }

    public function destroy(Request $request, SlideProject $slideProject): HttpResponse
    {
        $this->authorizeWorkspace($request, $slideProject);
        $slideProject->delete();

        return response()->noContent();
    }

    /**
     * Facebook Pages the editor can post to; empty while the user is not
     * allowed to use Facebook (pages_manage_posts App Review).
     *
     * @return Collection<int, SocialAccount>
     */
    private function facebookAccounts(Request $request, ?Workspace $workspace): Collection
    {
        if (! $workspace || ! $request->user()->canUseFacebook()) {
            return new Collection;
        }

        return SocialAccount::where('workspace_id', $workspace->id)
            ->where('provider', 'facebook')
            ->get(['id', 'handle', 'avatar']);
    }

    /**
     * @return Collection<int, SocialAccount>
     */
    private function tiktokAccounts(?Workspace $workspace): Collection
    {
        return $workspace
            ? SocialAccount::where('workspace_id', $workspace->id)
                ->where('provider', 'tiktok')
                ->get(['id', 'handle', 'avatar'])
            : new Collection;
    }

    private function authorizeWorkspace(Request $request, SlideProject $slideProject): void
    {
        $workspaceIds = Workspace::where('owner_id', $request->user()->id)->pluck('id');

        abort_unless($workspaceIds->contains($slideProject->workspace_id), 403);
    }
}
