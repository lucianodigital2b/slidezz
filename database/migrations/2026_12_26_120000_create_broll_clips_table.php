<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('broll_clips', function (Blueprint $table) {
            $table->id();
            $table->foreignId('workspace_id')->constrained()->cascadeOnDelete();
            $table->string('disk');
            $table->string('path');
            $table->string('thumb_path')->nullable();
            $table->string('original_name');
            $table->char('checksum', 64);
            $table->unsignedBigInteger('bytes')->default(0);
            $table->unsignedInteger('width')->default(0);
            $table->unsignedInteger('height')->default(0);
            $table->string('orientation')->default('portrait');
            $table->float('duration')->default(0);
            $table->string('status')->default('pending');
            $table->text('error')->nullable();
            $table->string('folder', 40)->nullable();
            $table->boolean('folder_locked')->default(false);
            $table->text('description')->nullable();
            $table->json('tags')->nullable();
            $table->unsignedTinyInteger('quality')->nullable();
            $table->float('best_start')->default(0);
            $table->unsignedInteger('used_count')->default(0);
            $table->timestamp('last_used_at')->nullable();
            $table->timestamps();

            $table->unique(['workspace_id', 'checksum']);
            $table->index(['workspace_id', 'folder']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('broll_clips');
    }
};
