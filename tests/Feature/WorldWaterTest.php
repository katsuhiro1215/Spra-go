<?php

use App\Models\ProfileRoad;
use App\Models\ProfileWater;
use App\Support\WorldRepair;

/*
|--------------------------------------------------------------------------
| 町の水を自分で引く(docs/design/2026-12-08-town-water-design.md 3・5章)
|--------------------------------------------------------------------------
|
| Lv3から。引けるのは、開いた区画の陸のマスで、目印・道・アイテム・自分の水がないところ。
| 消せるのは自分が引いた水だけ。追加も削除も、全部通るか全部通らないか。
|
*/

function postWater($test, array $add = [], array $remove = [])
{
    return $test->postJson('/api/world/water', ['add' => $add, 'remove' => $remove]);
}

function waterProfile(int $level = 3)
{
    $profile = createActiveProfile();
    $profile->update(['level' => $level]);

    return $profile;
}

it('引いた水は、町の custom_water・blocked に入る。海の water とは混ざらない', function () {
    waterProfile();

    postWater($this, [[5, 5], [5, 6]])->assertOk()->assertJsonPath('custom_water', [[5, 5], [5, 6]]);

    $land = $this->getJson('/api/world')->assertOk()->json('land');
    expect($land['custom_water'])->toBe([[5, 5], [5, 6]])
        ->and($land['blocked'])->toContain([5, 5])
        ->and($land['water'])->not->toContain([5, 5])
        ->and($land['water_max'])->toBe(100)
        ->and($land['water_min_level'])->toBe(3);
});

it('Lv3より前は引けない。レベルが足りれば引ける。消すのは、いつでもできる', function () {
    $profile = waterProfile(2);

    postWater($this, [[5, 5]])->assertStatus(422);
    expect(ProfileWater::count())->toBe(0);

    $profile->update(['level' => 3]);
    postWater($this, [[5, 5]])->assertOk();
    postWater($this, [], [[5, 5]])->assertOk()->assertJsonPath('custom_water', []);
});

it('水の上には、アイテムも道も置けない。水を消せば置ける', function () {
    $profile = waterProfile();
    $bench = $profile->worldItems()->create(['shop_item_id' => createDecoration()->id]);

    postWater($this, [[5, 5]])->assertOk();
    $this->patchJson("/api/world/items/{$bench->id}", ['x' => 5, 'y' => 5])->assertStatus(422);
    $this->postJson('/api/world/roads', ['add' => [[5, 5]]])->assertStatus(422);

    postWater($this, [], [[5, 5]])->assertOk();
    $this->patchJson("/api/world/items/{$bench->id}", ['x' => 5, 'y' => 5])->assertOk();
});

it('道の上にも、水は引けない', function () {
    waterProfile();
    $this->postJson('/api/world/roads', ['add' => [[5, 5]]])->assertOk();

    postWater($this, [[5, 5]])->assertStatus(422);
    expect(ProfileWater::count())->toBe(0);
});

it('ほかの人の水は、見えない・消せない', function () {
    $me = waterProfile();
    $sister = createFamilyMember($me);
    ProfileWater::create(['user_profile_id' => $sister->id, 'x' => 5, 'y' => 5]);

    $this->getJson('/api/world')->assertJsonPath('land.custom_water', []);
    postWater($this, [], [[5, 5]])->assertStatus(422);
    expect(ProfileWater::count())->toBe(1);
});

it('家族の町には、その人の引いた水が出る', function () {
    $me = waterProfile();
    $sister = createFamilyMember($me);
    ProfileWater::create(['user_profile_id' => $sister->id, 'x' => 5, 'y' => 5]);

    $this->getJson("/api/family/{$sister->id}")->assertOk()->assertJsonPath('land.custom_water', [[5, 5]]);
    expect($this->getJson("/api/family/{$sister->id}")->json('land.blocked'))->toContain([5, 5]);
});

it('引けない場所は422で、何も変わらない(雲・外・目印・もとの道・アイテムの上・もう引いた水)', function (int $x, int $y) {
    $profile = waterProfile();
    $profile->worldItems()->create(['shop_item_id' => createDecoration()->id, 'x' => 5, 'y' => 1]);
    ProfileWater::create(['user_profile_id' => $profile->id, 'x' => 6, 'y' => 6]);

    postWater($this, [[4, 4], [$x, $y]])->assertStatus(422);

    expect(ProfileWater::count())->toBe(1);
})->with([
    '雲の区画(竹林)' => [8, 2],
    '地図の外' => [32, 0],
    '目印(鳥居)' => [3, 0],
    '目印(家)' => [2, 2],
    'もとの道' => [3, 3],
    'アイテムの上' => [5, 1],
    'もう引いた水' => [6, 6],
]);

it('海のマスには引けない', function () {
    waterProfile(30);

    postWater($this, [[15, 0]])->assertStatus(422);
    postWater($this, [[14, 14]])->assertStatus(422);
});

it('消せるのは自分が引いた水だけ。引いていないマスは422で、何も変わらない', function () {
    waterProfile();
    postWater($this, [[5, 5], [5, 6]])->assertOk();

    postWater($this, [], [[5, 5], [4, 4]])->assertStatus(422);

    expect(ProfileWater::count())->toBe(2);
    postWater($this, [], [[5, 5]])->assertOk()->assertJsonPath('custom_water', [[5, 6]]);
});

it('引く・消すを同時に送れる。ただし両方からっぽ・形の違うものは422', function () {
    waterProfile();
    postWater($this, [[5, 5]])->assertOk();

    postWater($this, [[5, 6]], [[5, 5]])->assertOk()->assertJsonPath('custom_water', [[5, 6]]);
    postWater($this)->assertStatus(422);
    postWater($this, [[1]])->assertStatus(422);
    postWater($this, array_fill(0, 101, [5, 5]))->assertStatus(422);
});

it('同じマスを2回送っても、1つだけ引かれる(二重送信)', function () {
    waterProfile();

    postWater($this, [[5, 5], [5, 5]])->assertOk()->assertJsonPath('custom_water', [[5, 5]]);
    postWater($this, [[5, 5]])->assertStatus(422);
    expect(ProfileWater::count())->toBe(1);
});

it('引ける数には上限がある(設定の world.water_tool.max)', function () {
    config(['world.water_tool.max' => 3]);
    waterProfile();

    postWater($this, [[4, 4], [5, 4], [6, 4]])->assertOk();
    postWater($this, [[4, 5]])->assertStatus(422);
    postWater($this, [[4, 5]], [[4, 4]])->assertOk(); // 消しながらなら、数は増えない
    expect(ProfileWater::count())->toBe(3);
});

it('水を引くことで、コイン・経験値・ポイントは動かない', function () {
    $profile = waterProfile();
    $before = $profile->fresh()->only(['coins', 'xp', 'points']);

    postWater($this, [[5, 5]])->assertOk();

    expect($profile->fresh()->only(['coins', 'xp', 'points']))->toBe($before);
});

it('水が目印・もとの道・自分の道にかかったら、world:repair が水を消す(道と重なるときは道を残す。何度流しても同じ)', function () {
    $profile = waterProfile();
    postWater($this, [[5, 5]])->assertOk();
    // 目印(家 2,2)・自分の道(6,6)・雲の区画(8,2)に、水が残っている状態をつくる
    ProfileWater::create(['user_profile_id' => $profile->id, 'x' => 2, 'y' => 2]);
    ProfileWater::create(['user_profile_id' => $profile->id, 'x' => 6, 'y' => 6]);
    ProfileWater::create(['user_profile_id' => $profile->id, 'x' => 8, 'y' => 2]);
    ProfileRoad::create(['user_profile_id' => $profile->id, 'x' => 6, 'y' => 6]);

    $dry = WorldRepair::waters(true);
    expect($dry[$profile->id])->toBe([[2, 2], [6, 6], [8, 2]])->and(ProfileWater::count())->toBe(4);

    WorldRepair::waters();
    expect(ProfileWater::query()->pluck('x', 'y')->all())->toBe([5 => 5])
        ->and(ProfileRoad::count())->toBe(1)
        ->and(WorldRepair::waters())->toBe([]);
});

it('水を引いたあとレベルが変わっても(Lv2相当でも)、消すことはできる', function () {
    $profile = waterProfile(2);
    ProfileWater::create(['user_profile_id' => $profile->id, 'x' => 5, 'y' => 5]);

    postWater($this, [], [[5, 5]])->assertOk()->assertJsonPath('custom_water', []);
});

it('雲に隠れた区画の水は、町には出ない。区画が開けば出る', function () {
    $profile = waterProfile(3);
    ProfileWater::create(['user_profile_id' => $profile->id, 'x' => 8, 'y' => 2]);
    ProfileWater::create(['user_profile_id' => $profile->id, 'x' => 5, 'y' => 5]);

    expect($this->getJson('/api/world')->json('land.custom_water'))->toBe([[5, 5]]);

    $profile->update(['level' => 5]);
    expect($this->getJson('/api/world')->json('land.custom_water'))->toBe([[8, 2], [5, 5]]);
});
