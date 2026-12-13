<?php

namespace App\Support;

use App\Models\ProfileGamePlay;
use App\Models\UserProfile;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

/**
 * スプラのサンタ便(docs/design/2026-12-05-spru-santa-design.md)。スプララン(RunGame.php)と同じ考え方で、
 * 練習はサーバーに送らない。ここは本番だけ: 1日の回数・ランのタネ・点数をサーバーで確かめる。
 * 点数は画面が数える。サーバーは「その人数にとどけたなら、その時間で出せる点数か」を確かめて、受け付けるだけ
 */
class SantaGame
{
    public const GAME = 'spru_santa';

    /** 今日の本番の数(終えていない回、使った回も数える。10秒以内にやめた回は消えているので数えない) */
    public static function usedToday(UserProfile $profile): int
    {
        return $profile->gamePlays()->where('game', self::GAME)->where('played_on', Garden::today())->count();
    }

    public static function playsLeft(UserProfile $profile): int
    {
        return max(0, (int) config('games.spru_santa.daily_real_plays') - self::usedToday($profile));
    }

    /** その日の1回目のボーナスが、まだ残っているか(今日、終えた本番がまだない) */
    public static function bonusAvailable(UserProfile $profile): bool
    {
        return ! $profile->gamePlays()->where('game', self::GAME)->where('played_on', Garden::today())->whereNotNull('finished_at')->exists();
    }

    /** 入口の情報(終えた・やめたあとにも返す) */
    public static function summary(UserProfile $profile): array
    {
        $catalog = config('games.spru_santa.catalog');
        $endsOn = $catalog['ends_on'] ?? null;

        return [
            'best_score' => $profile->gamePlays()->where('game', self::GAME)->whereNotNull('finished_at')->max('score'),
            'real_plays_left' => self::playsLeft($profile),
            'real_plays_per_day' => (int) config('games.spru_santa.daily_real_plays'),
            'seeds' => (int) $profile->fresh()->run_seeds,
            'bonus_available' => self::bonusAvailable($profile),
            'bonus' => (int) config('games.spru_santa.first_play_bonus'),
            'limited' => $endsOn !== null,
            'ends_on' => $endsOn,
            'days_left' => $endsOn === null ? null : max(0, Carbon::parse(Garden::today())->diffInDays(Carbon::parse($endsOn))) + 1,
        ];
    }

    /** 本番を始める(1回ぶん使う)。コースを決める種を回に残す */
    public static function start(UserProfile $profile): array
    {
        abort_if(self::playsLeft($profile) <= 0, 422, 'きょうの本番はおしまい。あしたまた来てね。');

        $seed = random_int(1, 2_000_000_000);
        $play = $profile->gamePlays()->create([
            'game' => self::GAME,
            'difficulty' => config('games.spru_santa.difficulty'),
            'question_ids' => [],
            'played_on' => Garden::today(),
            'started_at' => now(),
            'santa_seed' => $seed,
        ]);

        return ['play_id' => $play->id, 'seed' => $seed] + self::summary($profile);
    }

    /** 始めて abandon_free_ms 以内のやめる: 回を消して、のこりを戻す */
    public static function abandon(ProfileGamePlay $play): array
    {
        return DB::transaction(function () use ($play) {
            // プロフィールを先にロックして、終えると同時に送られても、回が二重に動かないようにする
            $profile = UserProfile::whereKey($play->user_profile_id)->lockForUpdate()->firstOrFail();
            $play = $play->fresh();
            abort_if($play === null || $play->finished_at !== null, 409, 'この回はもう終わっています。');
            abort_if(self::elapsedMs($play) > config('games.spru_santa.abandon_free_ms'), 422, '始めてから時間がたっているので、「おわる」で終えてね。');
            $play->delete();

            return self::summary($profile);
        });
    }

    /** 終える。とどけた数・点数は、その時間で出せる範囲の中に入っているものだけ受け付ける */
    public static function finish(ProfileGamePlay $play, int $score, int $delivered): array
    {
        $earned = $bonus = 0;
        $profile = null;

        DB::transaction(function () use ($play, $score, $delivered, &$earned, &$bonus, &$profile) {
            // プロフィールを先にロックする(ボーナスの判定とタネの足し込みが、同時に来ても二重にならない)
            $profile = UserProfile::whereKey($play->user_profile_id)->lockForUpdate()->firstOrFail();
            $play = $play->fresh();
            abort_if($play === null || $play->finished_at !== null, 409, 'この回はもう終わっています。');
            $elapsed = self::elapsedMs($play);
            abort_if($elapsed > config('games.spru_santa.unfinished_expire_ms'), 422, 'この回は時間が切れました。');
            abort_if(
                $delivered > (int) config('games.spru_santa.course.target_count')
                    || $elapsed < self::minElapsedMs($delivered)
                    || $score > self::maxScore($delivered),
                422,
                'この記録は受け付けられません。',
            );

            $earned = min((int) config('games.spru_santa.max_seeds_per_play'), intdiv($score * (int) config('games.spru_santa.seeds_per_100_points'), 100));
            $bonus = self::bonusAvailable($profile) ? (int) config('games.spru_santa.first_play_bonus') : 0;
            $play->update([
                'finished_at' => now(), 'score' => $score, 'correct_count' => $delivered,
                'seeds_earned' => $earned + $bonus, 'rewarded' => true,
            ]);
            $profile->applyEconomy(['run_seed' => $earned + $bonus], 'santa_play');
        });

        return ['score' => $score, 'delivered' => $delivered, 'seeds_earned' => $earned + $bonus, 'bonus' => $bonus,
            'rank' => Ranking::rankOf($profile, self::GAME, config('games.spru_santa.difficulty'), 'family', 'all')] + self::summary($profile);
    }

    private static function elapsedMs(ProfileGamePlay $play): int
    {
        return (int) ($play->started_at->diffInMilliseconds(now(), true));
    }

    /** $delivered 軒にとどけるのに、最低かかる時間(ミリ秒)。いちばん速い速さで、まっすぐ進んでも、これよりは速くならない。少しの余裕つき */
    public static function minElapsedMs(int $delivered): int
    {
        if ($delivered <= 0) {
            return 0;
        }
        $course = config('games.spru_santa.course');
        $z = $course['first_target_z'] + ($delivered - 1) * $course['target_gap'];

        return (int) floor($z / $course['speed_max'] * 1000 * 0.9);
    }

    /** $delivered 軒にとどけた回で出せる、いちばん高い点数(全部パーフェクト+コンボ倍率の上限+よけを全部+ツリー) */
    public static function maxScore(int $delivered): int
    {
        $score = config('games.spru_santa.score');
        $total = 0.0;
        for ($k = 1; $k <= $delivered; $k++) {
            $total += $score['perfect'] * min($score['mult_max'], 1 + $score['mult_step'] * ($k - 1));
        }

        return (int) ceil(round($total, 6)) + $score['dodge'] * (int) config('games.spru_santa.course.max_obstacles') + $score['tree'];
    }
}
