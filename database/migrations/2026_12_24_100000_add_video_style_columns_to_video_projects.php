<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('video_projects', function (Blueprint $table) {
            $table->string('template')->nullable();
            $table->string('matte_path')->nullable();
            $table->json('preview_paths')->nullable();
            $table->string('preview_status')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('video_projects', function (Blueprint $table) {
            $table->dropColumn([
                'template',
                'matte_path',
                'preview_paths',
                'preview_status',
            ]);
        });
    }
};
