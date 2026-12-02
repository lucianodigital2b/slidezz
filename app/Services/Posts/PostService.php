<?php

namespace App\Services\Posts;

use App\Enums\ScheduleStatus;
use App\Models\ContentProject;
use App\Models\Schedule;
use App\Models\SocialAccount;
use App\Models\User;
use App\Models\Workspace;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Http\Client\Response;
use Illuminate\Http\File;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Process;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class PostService
{
    private const MAX_IMAGE_BYTES = 20 * 1024 * 1024;

    /** Instagram Reels through the Graph API take up to 300 MB. */
    public const MAX_VIDEO_BYTES = 300 * 1024 * 1024;

    /** Reels run from 3 seconds to 15 minutes. */
    private const MIN_VIDEO_SECONDS = 3;

    private const MAX_VIDEO_SECONDS = 15 * 60;

    /** Octane stops a request at 60 s, so the download gets less than that. */
    private const VIDEO_DOWNLOAD_TIMEOUT = 45;

    public function workspaceIds(User $user): Collection
    {
        return Workspace::where('owner_id', $user->id)->pluck('id');
    }

    public function accounts(User $user): Collection
    {
        return SocialAccount::whereIn('workspace_id', $this->workspaceIds($user))
            ->get(['id', 'workspace_id', 'provider', 'handle']);
    }

    public function list(User $user, ?string $from, ?string $to, ?string $status): Collection
    {
        return Schedule::whereHas('socialAccount', fn ($q) => $q->whereIn('workspace_id', $this->workspaceIds($user)))
            ->with(['contentProject', 'socialAccount'])
            ->when($from, fn ($q, $from) => $q->where('publish_at', '>=', Carbon::parse($from)->utc()))
            ->when($to, fn ($q, $to) => $q->where('publish_at', '<=', Carbon::parse($to)->utc()))
            ->when($status, fn ($q, $status) => $q->where('status', $status))
            ->orderBy('publish_at')
            ->limit(500)
            ->get();
    }

    /**
     * @param  UploadedFile[]  $files
     */
    public function createFromFiles(User $user, int $accountId, string $publishAt, ?string $caption, ?string $title, array $files): Schedule
    {
        $account = SocialAccount::whereIn('workspace_id', $this->workspaceIds($user))
            ->findOrFail($accountId);

        $disk = Storage::disk(config('filesystems.media_disk'));
        $folder = $this->newFolder($account);

        $paths = [];
        foreach (array_values($files) as $i => $file) {
            $paths[] = $disk->putFileAs($folder, $file, sprintf('%02d.%s', $i + 1, $file->extension()), 'public');
        }

        $project = $this->createContentProject($account, $paths, $caption, $title);

        return $this->schedule($account, $project, $publishAt);
    }

    public function createFromImageUrls(User $user, int $accountId, string $publishAt, ?string $caption, ?string $title, array $urls): Schedule
    {
        $account = SocialAccount::whereIn('workspace_id', $this->workspaceIds($user))
            ->findOrFail($accountId);

        if (count($urls) > 35) {
            throw ValidationException::withMessages(['image_urls' => 'A maximum of 35 image URLs is allowed.']);
        }

        $disk = Storage::disk(config('filesystems.media_disk'));
        $folder = $this->newFolder($account);

        $paths = [];
        try {
            foreach (array_values($urls) as $i => $url) {
                $image = $this->downloadImage((string) $url, $i + 1);
                $path = sprintf('%s/%02d.%s', $folder, $i + 1, $image['extension']);
                $disk->put($path, $image['binary'], 'public');
                $paths[] = $path;
            }
        } catch (\Throwable $e) {
            $disk->deleteDirectory($folder);

            throw $e;
        }

        $project = $this->createContentProject($account, $paths, $caption, $title);

        return $this->schedule($account, $project, $publishAt);
    }

    public function createFromVideoFile(User $user, int $accountId, string $publishAt, ?string $caption, ?string $title, UploadedFile $file): Schedule
    {
        $account = SocialAccount::whereIn('workspace_id', $this->workspaceIds($user))
            ->findOrFail($accountId);

        $this->probeVideo($file->getRealPath(), 'video');

        $disk = Storage::disk(config('filesystems.media_disk'));
        $folder = $this->newFolder($account);
        $extension = strtolower($file->extension()) === 'mov' ? 'mov' : 'mp4';
        $path = $disk->putFileAs($folder, $file, "video.{$extension}", 'public');

        $project = $this->createVideoProject($account, $path, $caption, $title);

        return $this->schedule($account, $project, $publishAt);
    }

    public function createFromVideoUrl(User $user, int $accountId, string $publishAt, ?string $caption, ?string $title, string $url): Schedule
    {
        $account = SocialAccount::whereIn('workspace_id', $this->workspaceIds($user))
            ->findOrFail($accountId);

        $disk = Storage::disk(config('filesystems.media_disk'));
        $folder = $this->newFolder($account);
        $tmp = tempnam(sys_get_temp_dir(), 'slidezz-video-');

        try {
            $this->fetchSafely($url, 'video_url', 'the video', self::MAX_VIDEO_BYTES, self::VIDEO_DOWNLOAD_TIMEOUT, $tmp);

            if (filesize($tmp) > self::MAX_VIDEO_BYTES) {
                throw ValidationException::withMessages(['video_url' => 'Could not use the video: file exceeds 300 MB.']);
            }

            $this->probeVideo($tmp, 'video_url');
            // mp4 and mov share one container (ffprobe calls both "mov,mp4,..."); the platforms read either.
            $path = $disk->putFileAs($folder, new File($tmp), 'video.mp4', 'public');

            $project = $this->createVideoProject($account, $path, $caption, $title);
        } catch (\Throwable $e) {
            $disk->deleteDirectory($folder);

            throw $e;
        } finally {
            @unlink($tmp);
        }

        return $this->schedule($account, $project, $publishAt);
    }

    public function createFromProject(User $user, int $accountId, string $publishAt, ?string $caption, int $contentProjectId): Schedule
    {
        $project = ContentProject::whereIn('workspace_id', $this->workspaceIds($user))
            ->findOrFail($contentProjectId);

        if ($project->status !== 'ready') {
            throw ValidationException::withMessages(['content_project_id' => 'This project is not ready yet.']);
        }

        $account = SocialAccount::whereIn('workspace_id', $this->workspaceIds($user))
            ->where('workspace_id', $project->workspace_id)
            ->findOrFail($accountId);

        if ($project->type === 'slideshow' && $account->provider !== 'tiktok') {
            throw ValidationException::withMessages(['social_account_id' => 'Generated slideshows can only be posted to a TikTok account.']);
        }

        if ($caption !== null) {
            $data = $project->script_data ?? [];
            $data['caption'] = $caption;
            $project->update(['script_data' => $data]);
        }

        return $this->schedule($account, $project, $publishAt);
    }

    public function update(User $user, Schedule $schedule, array $validated): Schedule
    {
        $this->authorize($user, $schedule);

        if (! in_array($schedule->status, [ScheduleStatus::Pending, ScheduleStatus::Failed], true)) {
            throw ValidationException::withMessages(['post' => 'Only pending or failed posts can be changed.']);
        }

        if (array_key_exists('caption', $validated) || isset($validated['title'])) {
            $project = $schedule->contentProject;
            $data = $project->script_data ?? [];
            if (array_key_exists('caption', $validated)) {
                $data['caption'] = (string) $validated['caption'];
            }
            $project->update(array_filter([
                'script_data' => $data,
                'title' => $validated['title'] ?? null,
            ]));
        }

        if (isset($validated['publish_at'])) {
            $schedule->update([
                'publish_at' => Carbon::parse($validated['publish_at'])->utc(),
                'status' => ScheduleStatus::Pending,
                'error_log' => null,
            ]);
        }

        return $schedule->fresh(['contentProject', 'socialAccount']);
    }

    public function duplicate(User $user, Schedule $schedule, string $publishAt): Schedule
    {
        $this->authorize($user, $schedule);

        $copy = Schedule::create([
            'content_project_id' => $schedule->content_project_id,
            'social_account_id' => $schedule->social_account_id,
            'publish_at' => Carbon::parse($publishAt)->utc(),
            'status' => ScheduleStatus::Pending,
        ]);

        return $copy->load(['contentProject', 'socialAccount']);
    }

    public function delete(User $user, Schedule $schedule): void
    {
        $this->authorize($user, $schedule);

        if ($schedule->status === ScheduleStatus::Publishing) {
            throw ValidationException::withMessages(['post' => 'This post is being published right now.']);
        }

        $schedule->delete();
    }

    public function authorize(User $user, Schedule $schedule): void
    {
        if (! $this->workspaceIds($user)->contains($schedule->socialAccount->workspace_id)) {
            throw new AuthorizationException;
        }
    }

    public function findForUser(User $user, int $id): Schedule
    {
        return Schedule::whereHas('socialAccount', fn ($q) => $q->whereIn('workspace_id', $this->workspaceIds($user)))
            ->with(['contentProject', 'socialAccount'])
            ->findOrFail($id);
    }

    public function present(Schedule $s): array
    {
        $data = $s->contentProject->script_data ?? [];

        return [
            'id' => $s->id,
            'group_id' => $s->group_id,
            'status' => $s->status->value,
            'publish_at' => $s->publish_at->toISOString(),
            'error_log' => $s->error_log,
            'platform_post_id' => $s->platform_post_id,
            'content_project_id' => $s->content_project_id,
            'type' => $s->contentProject->type,
            'title' => $s->contentProject->title,
            'caption' => (string) ($data['caption'] ?? ''),
            'social_account' => [
                'id' => $s->socialAccount->id,
                'provider' => $s->socialAccount->provider,
                'handle' => $s->socialAccount->handle,
            ],
        ];
    }

    /**
     * SSRF-safe download of an image URL.
     * Returns ['binary' => string, 'extension' => string].
     */
    private function downloadImage(string $url, int $index): array
    {
        $body = $this->fetchSafely($url, 'image_urls', "image {$index}", self::MAX_IMAGE_BYTES, 30)->body();

        if (strlen($body) > self::MAX_IMAGE_BYTES) {
            throw ValidationException::withMessages(['image_urls' => "Could not use image {$index}: file exceeds 20 MB."]);
        }

        $info = @getimagesizefromstring($body);

        if ($info === false) {
            throw ValidationException::withMessages(['image_urls' => "Could not use image {$index}: not a valid image."]);
        }

        $mime = $info['mime'] ?? '';

        $extensions = [
            'image/jpeg' => 'jpg',
            'image/png' => 'png',
            'image/webp' => 'webp',
        ];

        if (! isset($extensions[$mime])) {
            throw ValidationException::withMessages(['image_urls' => "Could not use image {$index}: unsupported mime type {$mime}."]);
        }

        return [
            'binary' => $body,
            'extension' => $extensions[$mime],
        ];
    }

    /**
     * SSRF-safe GET: HTTPS only, public IPs only, pinned to the checked IP, no
     * redirects, and stopped once it passes $maxBytes. With $sink the body is
     * streamed to that file instead of memory (videos are too big for a worker).
     */
    private function fetchSafely(string $url, string $field, string $label, int $maxBytes, int $timeout, ?string $sink = null): Response
    {
        $parts = parse_url($url);

        if (! isset($parts['scheme'], $parts['host']) || $parts['scheme'] !== 'https') {
            throw ValidationException::withMessages([$field => "Could not use {$label}: only HTTPS URLs are allowed."]);
        }

        $host = $parts['host'];
        $ip = $this->publicIpFor($host);

        if ($ip === null) {
            throw ValidationException::withMessages([$field => "Could not use {$label}: host IP is not public."]);
        }

        $limit = $maxBytes >= 1024 * 1024 ? intdiv($maxBytes, 1024 * 1024).' MB' : "{$maxBytes} bytes";
        $options = [
            'allow_redirects' => false,
            // Connect to the IP we checked, so DNS can't change between check and download.
            'curl' => [CURLOPT_RESOLVE => ["{$host}:".($parts['port'] ?? 443).":{$ip}"]],
            'progress' => function ($total, $downloaded) use ($maxBytes): void {
                if ($total > $maxBytes || $downloaded > $maxBytes) {
                    throw new \RuntimeException('too large');
                }
            },
        ];

        if ($sink !== null) {
            $options['sink'] = $sink;
        }

        try {
            $response = Http::timeout($timeout)->withOptions($options)->get($url);
        } catch (\Throwable) {
            $message = $sink !== null
                ? "Could not use {$label}: download failed, took too long or file exceeds {$limit}. If the download is slow, upload the file instead."
                : "Could not use {$label}: download failed or file exceeds {$limit}.";

            throw ValidationException::withMessages([$field => $message]);
        }

        if (! $response->successful()) {
            throw ValidationException::withMessages([$field => "Could not use {$label}: download failed with status {$response->status()}."]);
        }

        return $response;
    }

    /**
     * Checks with ffprobe that the file is a video Reels accept: a video stream
     * and 3 s to 15 min. Protected so tests can skip the real binary.
     */
    protected function probeVideo(string $path, string $field): void
    {
        $ffprobe = str_replace('ffmpeg', 'ffprobe', config('services.ffmpeg.binary', 'ffmpeg'));

        $result = Process::timeout(30)->run([
            $ffprobe, '-v', 'error',
            '-show_entries', 'format=duration:stream=codec_type',
            '-of', 'json', $path,
        ]);

        $info = $result->successful() ? json_decode($result->output(), true) : null;
        $hasVideo = collect($info['streams'] ?? [])->contains(fn ($s) => ($s['codec_type'] ?? null) === 'video');

        if (! $hasVideo) {
            throw ValidationException::withMessages([$field => 'Could not use the video: not a valid video file (send mp4 or mov).']);
        }

        $seconds = (float) ($info['format']['duration'] ?? 0);

        if ($seconds < self::MIN_VIDEO_SECONDS || $seconds > self::MAX_VIDEO_SECONDS) {
            throw ValidationException::withMessages([$field => sprintf('Could not use the video: it lasts %.1f s, it must be between 3 seconds and 15 minutes.', $seconds)]);
        }
    }

    /**
     * Same shape as a rendered video sent from the editor (TikTokDraftController):
     * Instagram and Facebook read video_url, TikTok reads script_data.video_path.
     */
    private function createVideoProject(SocialAccount $account, string $path, ?string $caption, ?string $title): ContentProject
    {
        $disk = Storage::disk(config('filesystems.media_disk'));

        return ContentProject::create([
            'workspace_id' => $account->workspace_id,
            'title' => $title ?? Str::limit((string) ($caption ?? ''), 80) ?: 'Untitled',
            'type' => 'video',
            'status' => 'ready',
            'video_url' => url($disk->url($path)),
            'script_data' => [
                'caption' => $caption ?? '',
                'video_path' => $path,
            ],
        ]);
    }

    /**
     * The first IPv4 address of the host, or null when any of its addresses is
     * private or reserved. Protected so tests can skip real DNS.
     */
    protected function publicIpFor(string $host): ?string
    {
        $ips = filter_var($host, FILTER_VALIDATE_IP) ? [$host] : (gethostbynamel($host) ?: []);

        if ($ips === []) {
            return null;
        }

        foreach ($ips as $ip) {
            if (! filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE)) {
                return null;
            }
        }

        return $ips[0];
    }

    private function newFolder(SocialAccount $account): string
    {
        return "api/{$account->workspace_id}/".Str::uuid();
    }

    /**
     * Instagram gets the public image URLs (carousel needs 2+), TikTok reads the stored paths.
     *
     * @param  string[]  $paths
     */
    private function createContentProject(SocialAccount $account, array $paths, ?string $caption, ?string $title): ContentProject
    {
        $disk = Storage::disk(config('filesystems.media_disk'));
        $urls = array_map(fn (string $path): string => url($disk->url($path)), $paths);
        $single = count($paths) === 1 && $account->provider === 'instagram';

        return ContentProject::create([
            'workspace_id' => $account->workspace_id,
            'title' => $title ?? Str::limit((string) ($caption ?? ''), 80) ?: 'Untitled',
            'type' => $single ? 'image' : 'carousel',
            'status' => 'ready',
            'script_data' => array_filter([
                'caption' => $caption ?? '',
                'slides' => array_map(fn (string $path): array => ['path' => $path], $paths),
                'image_urls' => $urls,
                'image_url' => $single ? $urls[0] : null,
            ], fn ($value) => $value !== null),
        ]);
    }

    private function schedule(SocialAccount $account, ContentProject $project, string $publishAt): Schedule
    {
        $schedule = Schedule::create([
            'content_project_id' => $project->id,
            'social_account_id' => $account->id,
            'publish_at' => Carbon::parse($publishAt)->utc(),
            'status' => ScheduleStatus::Pending,
        ]);

        return $schedule->load(['contentProject', 'socialAccount']);
    }
}
