<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('beta_codes', function (Blueprint $table) {
            $table->id();
            $table->string('code', 32)->unique();
            $table->string('note')->nullable();
            $table->unsignedInteger('days');
            $table->unsignedInteger('credits')->default(0);
            // Null = unlimited uses (one code shared in a group).
            $table->unsignedInteger('max_uses')->nullable();
            $table->unsignedInteger('uses')->default(0);
            $table->timestamp('expires_at')->nullable();
            $table->timestamp('disabled_at')->nullable();
            $table->timestamps();
        });

        Schema::create('beta_code_redemptions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('beta_code_id')->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->timestamps();
            $table->unique(['beta_code_id', 'user_id']);
        });

        Schema::table('users', function (Blueprint $table) {
            $table->timestamp('beta_expires_at')->nullable()->after('pass_expires_at');
        });
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn('beta_expires_at');
        });
        Schema::dropIfExists('beta_code_redemptions');
        Schema::dropIfExists('beta_codes');
    }
};
