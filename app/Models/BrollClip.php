<?php

namespace App\Models;

use Database\Factories\BrollClipFactory;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Storage;

class BrollClip extends Model
{
    /** @use HasFactory<BrollClipFactory> */
    use HasFactory;

    public const FOLDERS = [
        'talking_head',
        'people',
        'home',
        'work',
        'laptop',
        'travel',
        'city',
        'nature',
        'food',
        'fitness',
        'beauty',
        'product',
        'screen',
        'other',
    ];

    protected $fillable = [
        'workspace_id',
        'disk',
        'path',
        'thumb_path',
        'original_name',
        'checksum',
        'bytes',
        'width',
        'height',
        'orientation',
        'duration',
        'status',
        'error',
        'folder',
        'folder_locked',
        'description',
        'tags',
        'quality',
        'best_start',
        'used_count',
        'last_used_at',
    ];

    protected $casts = [
        'bytes' => 'integer',
        'width' => 'integer',
        'height' => 'integer',
        'duration' => 'float',
        'status' => 'string',
        'folder_locked' => 'boolean',
        'tags' => 'array',
        'quality' => 'integer',
        'best_start' => 'float',
        'used_count' => 'integer',
        'last_used_at' => 'datetime',
    ];

    public function scopeForWorkspace(Builder $query, int $workspaceId): Builder
    {
        return $query->where('workspace_id', $workspaceId);
    }

    public function publicUrl(): ?string
    {
        return $this->path
            ? url(Storage::disk($this->disk)->url($this->path))
            : null;
    }

    public function thumbUrl(): ?string
    {
        return $this->thumb_path
            ? url(Storage::disk($this->disk)->url($this->thumb_path))
            : null;
    }

    /**
     * @return array<string, mixed>
     */
    public function toItem(): array
    {
        return [
            'id' => $this->id,
            'name' => $this->original_name,
            'url' => $this->publicUrl(),
            'thumb' => $this->thumbUrl(),
            'duration' => (float) $this->duration,
            'orientation' => $this->orientation,
            'status' => $this->status,
            'error' => $this->error,
            'folder' => $this->folder,
            'description' => $this->description,
            'tags' => $this->tags ?? [],
            'quality' => $this->quality,
            'best_start' => (float) $this->best_start,
            'used_count' => $this->used_count,
        ];
    }

    public function isBest(): bool
    {
        return $this->quality !== null && $this->quality >= 8;
    }
}
