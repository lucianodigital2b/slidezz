<?php

namespace App\Models;

use Database\Factories\VideoProjectFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\URL;

/**
 * A short-form video assembled from a timeline of image and video clips plus an
 * optional music track, previewed in the browser and rendered to MP4 by Remotion.
 *
 * The timeline shape is defined in resources/js/remotion/timeline.ts.
 */
class VideoProject extends Model
{
    /** @use HasFactory<VideoProjectFactory> */
    use HasFactory;

    public const FORMATS = ['stories', 'post'];

    public const TRANSITIONS = ['none', 'fade', 'slide', 'wipe'];

    public const TEXT_POSITIONS = ['top', 'center', 'bottom'];

    public const AUTO_EDIT_STATUSES = [
        'awaiting_upload',
        'pending',
        'transcribing',
        'planning',
        'matting',
        'done',
        'failed',
    ];

    public const PREVIEW_STATUSES = ['pending', 'done', 'failed'];

    protected $fillable = [
        'workspace_id',
        'slide_project_id',
        'title',
        'format',
        'timeline',
        'status',
        'render_progress',
        'video_path',
        'render_error',
        'rendered_at',
        'source_recording_path',
        'auto_edit_status',
        'auto_edit_error',
        'transcript',
        'auto_edit_plan',
        'auto_edit_language',
        'auto_edit_caption_style',
        'template',
        'matte_path',
        'preview_paths',
        'preview_status',
        'use_broll',
    ];

    protected $attributes = [
        'timeline' => '{"clips":[],"audio":null}',
    ];

    protected $casts = [
        'timeline' => 'array',
        'render_progress' => 'integer',
        'rendered_at' => 'datetime',
        'transcript' => 'array',
        'auto_edit_plan' => 'array',
        'preview_paths' => 'array',
        'use_broll' => 'boolean',
    ];

    public function workspace()
    {
        return $this->belongsTo(Workspace::class);
    }

    public function slideProject()
    {
        return $this->belongsTo(SlideProject::class);
    }

    public function isRendering(): bool
    {
        return $this->status === 'rendering';
    }

    public function videoUrl(): ?string
    {
        return $this->video_path
            ? url(Storage::disk(config('filesystems.media_disk'))->url($this->video_path))
            : null;
    }

    public function sourceRecordingUrl(): ?string
    {
        return $this->source_recording_path
            ? url(Storage::disk(config('filesystems.media_disk'))->url($this->source_recording_path))
            : null;
    }

    public function matteUrl(): ?string
    {
        return $this->matte_path
            ? url(Storage::disk(config('filesystems.media_disk'))->url($this->matte_path))
            : null;
    }

    /**
     * @return list<string>
     */
    public function previewUrls(): array
    {
        return array_values(array_map(
            fn (string $path): string => url(Storage::disk(config('filesystems.media_disk'))->url($path)),
            $this->preview_paths ?? [],
        ));
    }

    public function uploadLink(): string
    {
        return URL::temporarySignedRoute('video-upload.show', now()->addHours(24), $this);
    }

    public function isAutoEditing(): bool
    {
        return in_array($this->auto_edit_status, ['pending', 'transcribing', 'planning', 'matting'], true);
    }

    public function autoEditLanguage(): ?string
    {
        return $this->auto_edit_language ?? null;
    }

    public function autoEditCaptionStyle(): string
    {
        return $this->auto_edit_caption_style ?? 'bold';
    }

    /**
     * The MCP-facing status, combining the auto-edit pipeline and renderer state.
     */
    public function mcpStatus(): string
    {
        if ($this->auto_edit_status === 'failed' || $this->status === 'failed') {
            return 'failed';
        }

        if ($this->isAutoEditing()) {
            return 'editing';
        }

        if ($this->status === 'rendering') {
            return 'rendering';
        }

        if ($this->status === 'ready') {
            return 'ready';
        }

        if ($this->auto_edit_status === 'done') {
            return 'edited';
        }

        if ($this->auto_edit_status === 'awaiting_upload') {
            return 'awaiting_upload';
        }

        return 'draft';
    }

    /**
     * Where this project's uploads and renders live on the media disk.
     */
    public function storageDirectory(): string
    {
        return "videos/{$this->workspace_id}/{$this->id}";
    }
}
