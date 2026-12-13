<?php

use App\Models\ProfileGamePlay;
use App\Support\SantaGame;
use Illuminate\Support\Carbon;

/*
|--------------------------------------------------------------------------
| スプラのサンタ便(docs/design/2026-12-05-spru-santa-design.md)
|--------------------------------------------------------------------------
|
| 練習はサーバーに送らない。本番は1日2回・ランのタネ・ランキング。コイン・経験値・学習ポイントは出ない。
| 点数は画面が数え、サーバーは「その軒数にとどけたなら、その時間で出せる点数か」を確かめて受け付ける。
|
*/

beforeEach(function () {
    $this->travelTo(Carbon::parse('2026-12-13 03:00:00', 'UTC')); // 日本時間 12/13 12:00
    config(['games.spru_santa.catalog' => ['released_on' => '2026-12-12', 'ends_on' => '2026-12-25', 'season' => null]]);
});

function startSanta($test): array
{
    return $test->postJson('/api/games/spru-santa/plays')->assertOk()->json();
}

/** 始めてから $seconds 秒あとに終える */
function finishSanta($test, array $start, int $seconds, int $score, int $delivered)
{
    $test->travel($seconds)->seconds();

    return $test->postJson("/api/games/spru-santa/plays/{$start['play_id']}/finish", ['score' => $score, 'delivered' => $delivered]);
}

it('入口: ベスト・今日の本番ののこり・タネの財布・期間を返す', function () {
    $profile = createActiveProfile();
    $profile->update(['run_seeds' => 120]);
    $profile->gamePlays()->create(['game' => 'spru_santa', 'difficulty' => 'ふつう', 'question_ids' => [], 'finished_at' => now(), 'played_on' => '2026-12-12', 'score' => 900]);

    $this->getJson('/api/games/spru-santa')
        ->assertOk()
        ->assertJsonPath('best_score', 900)
        ->assertJsonPath('real_plays_left', 2)
        ->assertJsonPath('real_plays_per_day', 2)
        ->assertJsonPath('seeds', 120)
        ->assertJsonPath('ends_on', '2026-12-25')
        ->assertJsonPath('bonus_available', true);
});

it('本番を始めると、のこりが1つ減り、コースの種が回に残る。3回目は始められない', function () {
    createActiveProfile();

    $start = startSanta($this);
    expect($start['seed'])->toBeInt()->and($start['play_id'])->toBeInt();
    $play = ProfileGamePlay::findOrFail($start['play_id']);
    expect($play->game)->toBe('spru_santa')->and($play->santa_seed)->toBe($start['seed']);
    $this->getJson('/api/games/spru-santa')->assertJsonPath('real_plays_left', 1);

    startSanta($this);
    $this->postJson('/api/games/spru-santa/plays')->assertStatus(422);
});

it('日本時間で日付が変わると、本番のこりが2に戻る', function () {
    createActiveProfile();
    startSanta($this);
    startSanta($this);

    $this->travelTo(Carbon::parse('2026-12-13 15:00:00', 'UTC')); // 日本時間 12/14 0:00
    $this->getJson('/api/games/spru-santa')->assertJsonPath('real_plays_left', 2);
});

it('期間の前・後は404。終わる日は遊べる', function () {
    createActiveProfile();

    config(['games.spru_santa.catalog' => ['released_on' => '2026-12-14', 'ends_on' => '2026-12-25', 'season' => null]]);
    $this->getJson('/api/games/spru-santa')->assertNotFound();

    config(['games.spru_santa.catalog' => ['released_on' => '2026-12-01', 'ends_on' => '2026-12-12', 'season' => null]]);
    $this->getJson('/api/games/spru-santa')->assertNotFound();
    $this->postJson('/api/games/spru-santa/plays')->assertNotFound();

    config(['games.spru_santa.catalog' => ['released_on' => '2026-12-01', 'ends_on' => '2026-12-13', 'season' => null]]);
    $this->getJson('/api/games/spru-santa')->assertOk();
});

it('公開の日が決まっていない間(2099年)は、出ない', function () {
    createActiveProfile();
    config(['games.spru_santa.catalog' => ['released_on' => '2099-01-01', 'ends_on' => null, 'season' => null]]);

    $this->getJson('/api/games/spru-santa')->assertNotFound();
});

it('10秒以内にやめると、回を消してのこりを戻す。10秒をこえたら422', function () {
    createActiveProfile();
    $start = startSanta($this);

    $this->travel(5)->seconds();
    $this->postJson("/api/games/spru-santa/plays/{$start['play_id']}/abandon")->assertOk()->assertJsonPath('real_plays_left', 2);
    expect(ProfileGamePlay::find($start['play_id']))->toBeNull();

    $second = startSanta($this);
    $this->travel(11)->seconds();
    $this->postJson("/api/games/spru-santa/plays/{$second['play_id']}/abandon")->assertStatus(422);
    expect(ProfileGamePlay::find($second['play_id']))->not->toBeNull();
});

it('終えると、もらったタネ(100点につき6個)・財布が決まる。1回目はボーナス+50', function () {
    $profile = createActiveProfile();
    $start = startSanta($this);

    finishSanta($this, $start, 60, 1000, 12)
        ->assertOk()
        ->assertJsonPath('score', 1000)
        ->assertJsonPath('delivered', 12)
        ->assertJsonPath('seeds_earned', 110)
        ->assertJsonPath('bonus', 50)
        ->assertJsonPath('seeds', 110)
        ->assertJsonPath('best_score', 1000)
        ->assertJsonPath('real_plays_left', 1);
    expect($profile->fresh()->run_seeds)->toBe(110);

    // 2回目はボーナスなし
    $second = startSanta($this);
    finishSanta($this, $second, 60, 500, 8)->assertOk()->assertJsonPath('seeds_earned', 30)->assertJsonPath('bonus', 0);
    expect($profile->fresh()->run_seeds)->toBe(140);
});

it('コイン・経験値・学習ポイント・スイムコインは増えない', function () {
    $profile = createActiveProfile();
    $before = $profile->fresh()->only(['coins', 'xp', 'points', 'swim_coins']);
    $start = startSanta($this);

    finishSanta($this, $start, 60, 1000, 12)->assertOk();

    expect($profile->fresh()->only(['coins', 'xp', 'points', 'swim_coins']))->toBe($before);
});

it('1回にもらえるタネは300個まで(ボーナスは別)。満点の目安(約5000点)で上限になる', function () {
    $profile = createActiveProfile();
    $start = startSanta($this);

    finishSanta($this, $start, 90, 5100, 24)->assertOk()->assertJsonPath('seeds_earned', 350);
    expect($profile->fresh()->run_seeds)->toBe(350);
});

it('とどけた軒数で出せない点数・かかるはずの時間より短い記録は、受け付けない(記録にも財布にも入らない)', function () {
    $profile = createActiveProfile();

    // 3軒でとれる点数は、多くても 100+110+120 + よけ700 + ツリー200 = 1230
    $start = startSanta($this);
    finishSanta($this, $start, 60, 1231, 3)->assertStatus(422);
    expect($profile->fresh()->run_seeds)->toBe(0)->and(ProfileGamePlay::find($start['play_id'])->finished_at)->toBeNull();

    // 24軒にとどくには、最低でも (70+23×45)÷25×0.9 = 約39秒かかる
    $other = startSanta($this);
    finishSanta($this, $other, 20, 3000, 24)->assertStatus(422);
    expect($profile->fresh()->run_seeds)->toBe(0);

    // 24軒を超える数は、形が合わない
    $this->postJson("/api/games/spru-santa/plays/{$start['play_id']}/finish", ['score' => 100, 'delivered' => 25])->assertStatus(422);
});

it('1軒もとどけなくても、終えられる(タネは点数ぶんだけ。ボーナスは付く)', function () {
    $profile = createActiveProfile();
    $start = startSanta($this);

    finishSanta($this, $start, 30, 40, 0)->assertOk()->assertJsonPath('seeds_earned', 52)->assertJsonPath('bonus', 50);
    expect($profile->fresh()->run_seeds)->toBe(52);
});

it('二重には終えられない。ほかの人の回は終えられない', function () {
    createActiveProfile();
    $start = startSanta($this);
    finishSanta($this, $start, 60, 800, 10)->assertOk();
    $this->postJson("/api/games/spru-santa/plays/{$start['play_id']}/finish", ['score' => 800, 'delivered' => 10])->assertStatus(409);

    createActiveProfile(); // 別の人に替わる。元の回は他人の回
    $this->postJson("/api/games/spru-santa/plays/{$start['play_id']}/finish", ['score' => 1, 'delivered' => 0])->assertNotFound();
});

it('終えていない前の回は、新しく始めるとき「使った・タネなし」になる', function () {
    $profile = createActiveProfile();
    $first = startSanta($this);
    $this->travel(30)->seconds();
    startSanta($this);

    expect(ProfileGamePlay::find($first['play_id']))->not->toBeNull()
        ->and(ProfileGamePlay::find($first['play_id'])->finished_at)->toBeNull();
    $this->getJson('/api/games/spru-santa')->assertJsonPath('real_plays_left', 0);
    expect($profile->fresh()->run_seeds)->toBe(0);
});

it('ランキングには本番の終えた回だけが載る', function () {
    createActiveProfile();
    $start = startSanta($this);
    finishSanta($this, $start, 60, 1000, 12)->assertOk();
    startSanta($this); // 終えていない回

    $this->getJson('/api/games/spru-santa/ranking?scope=family&difficulty=ふつう&period=all')
        ->assertOk()
        ->assertJsonPath('rows.0.rank', 1)
        ->assertJsonPath('rows.0.value', 1000)
        ->assertJsonCount(1, 'rows');
});

it('ミニゲームの全体の上限には数えず、今週のゲームにもならない。一覧に、期間つきで出る', function () {
    $profile = createActiveProfile();
    startSanta($this);

    expect(\App\Support\GameRollout::featured())->not->toBe(SantaGame::GAME);
    $list = \App\Support\GameRollout::list($profile);
    expect($list[count($list) - 1])->toMatchArray(['key' => 'spru-santa', 'featured' => false, 'limited' => true, 'ends_on' => '2026-12-25']);
});

it('点数の上限: 24軒で約5150。軒数が少ないほど低い', function () {
    expect(SantaGame::maxScore(24))->toBe(5150)
        ->and(SantaGame::maxScore(3))->toBe(1230)
        ->and(SantaGame::maxScore(0))->toBe(900)
        ->and(SantaGame::minElapsedMs(24))->toBeGreaterThan(38000)->toBeLessThan(40000)
        ->and(SantaGame::minElapsedMs(0))->toBe(0);
});
