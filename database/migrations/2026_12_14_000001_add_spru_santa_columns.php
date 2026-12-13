<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** スプラのサンタ便(docs/design/2026-12-05-spru-santa-design.md)。コースを決める乱数の種。点数・ごほうびは、既存のカラム(score・seeds_earned・correct_count・started_at)を使う */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('profile_game_plays', function (Blueprint $table) {
            $table->unsignedInteger('santa_seed')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('profile_game_plays', fn (Blueprint $table) => $table->dropColumn('santa_seed'));
    }
};
