<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('video_templates', function (Blueprint $table) {
            $table->id();
            $table->foreignId('workspace_id')->constrained()->cascadeOnDelete();
            $table->string('name');
            $table->string('style');
            $table->json('settings');
            $table->timestamps();

            $table->index(['workspace_id', 'style']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('video_templates');
    }
};
