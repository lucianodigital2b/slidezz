<?php

namespace App\Models;

use Database\Factories\VideoTemplateFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class VideoTemplate extends Model
{
    /** @use HasFactory<VideoTemplateFactory> */
    use HasFactory;

    protected $fillable = [
        'workspace_id',
        'name',
        'style',
        'settings',
    ];

    protected $casts = [
        'settings' => 'array',
    ];

    public function workspace(): BelongsTo
    {
        return $this->belongsTo(Workspace::class);
    }
}
