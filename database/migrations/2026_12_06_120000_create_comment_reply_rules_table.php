<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('comment_reply_rules', function (Blueprint $table) {
            $table->id();
            $table->foreignId('workspace_id')->constrained()->cascadeOnDelete();
            $table->foreignId('social_account_id')->constrained()->cascadeOnDelete();
            $table->string('name');
            $table->string('platform_post_id')->nullable();
            $table->json('keywords')->nullable();
            $table->text('dm_message');
            $table->text('public_reply')->nullable();
            $table->string('status')->default('active');
            $table->timestamps();

            $table->index(['social_account_id', 'status']);
        });

        Schema::create('comment_replies', function (Blueprint $table) {
            $table->id();
            $table->foreignId('comment_reply_rule_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('social_account_id')->constrained()->cascadeOnDelete();
            $table->string('comment_id')->unique();
            $table->string('platform_post_id')->nullable();
            $table->string('commenter_id')->nullable();
            $table->string('commenter_username')->nullable();
            $table->text('comment_text')->nullable();
            $table->string('status')->default('pending');
            $table->text('error')->nullable();
            $table->timestamp('sent_at')->nullable();
            $table->timestamps();

            $table->index(['social_account_id', 'created_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('comment_replies');
        Schema::dropIfExists('comment_reply_rules');
    }
};
