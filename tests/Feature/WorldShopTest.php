<?php

use App\Models\Owner;
use App\Models\ShopItem;
use Database\Seeders\WorldItemSeeder;

it('ショップ一覧に町のアイテムが通貨・必要レベル・絵の指定・ロック状態つきで返る', function () {
    createActiveProfile();
    createDecoration(['name' => 'ベンチ', 'min_level' => 1]);
    createDecoration(['name' => '屋台', 'min_level' => 5, 'meta' => ['asset_key' => 'stall']]);

    $response = $this->getJson('/api/shop')->assertOk();

    $decorations = collect($response->json())->where('type', 'decoration')->keyBy('name');
    expect($decorations['ベンチ'])->toMatchArray([
        'currency' => 'point',
        'min_level' => 1,
        'asset_key' => 'bench',
        'locked' => false,
    ]);
    expect($decorations['屋台']['locked'])->toBeTrue();
});

it('学習ポイントで町のアイテムを買うとポイントが減り、バッグに入る', function () {
    $profile = createActiveProfile();
    $profile->update(['points' => 100]);
    $item = createDecoration(['price' => 30]);

    $response = $this->postJson("/api/shop/{$item->id}/purchase")->assertOk();

    $response->assertJsonPath('profile.points', 70)
        ->assertJsonPath('world_item.shop_item_id', $item->id)
        ->assertJsonPath('world_item.asset_key', 'bench')
        ->assertJsonPath('world_item.x', null)
        ->assertJsonPath('world_item.y', null);
    expect($profile->fresh()->points)->toBe(70);
    expect($profile->fresh()->coins)->toBe(0);
    $this->assertDatabaseHas('profile_world_items', [
        'user_profile_id' => $profile->id,
        'shop_item_id' => $item->id,
        'x' => null,
        'y' => null,
    ]);
    $this->assertDatabaseHas('user_profile_items', [
        'user_profile_id' => $profile->id,
        'shop_item_id' => $item->id,
    ]);
});

it('必要レベルに届いていないと買えない', function () {
    $profile = createActiveProfile();
    $profile->update(['points' => 500]);
    $item = createDecoration(['min_level' => 5]);

    $this->postJson("/api/shop/{$item->id}/purchase")
        ->assertStatus(422)
        ->assertJsonPath('message', 'レベルが足りません。');

    expect($profile->fresh()->points)->toBe(500);
    $this->assertDatabaseCount('profile_world_items', 0);
});

it('学習ポイントが足りないと買えない', function () {
    $profile = createActiveProfile();
    $profile->update(['points' => 10]);
    $item = createDecoration(['price' => 30]);

    $this->postJson("/api/shop/{$item->id}/purchase")
        ->assertStatus(422)
        ->assertJsonPath('message', 'ポイントが足りません。');

    $this->assertDatabaseCount('profile_world_items', 0);
});

it('残高がちょうど1回分のとき、2回目の購入は失敗し残高はマイナスにならない', function () {
    $profile = createActiveProfile();
    $profile->update(['points' => 30]);
    $item = createDecoration(['price' => 30]);

    $this->postJson("/api/shop/{$item->id}/purchase")->assertOk();
    $this->postJson("/api/shop/{$item->id}/purchase")->assertStatus(422);

    expect($profile->fresh()->points)->toBe(0);
    $this->assertDatabaseCount('profile_world_items', 1);
});

it('コインを持っていても町のアイテムはコインでは買えない', function () {
    $profile = createActiveProfile();
    $profile->update(['coins' => 1000, 'points' => 0]);
    $item = createDecoration(['price' => 30]);

    $this->postJson("/api/shop/{$item->id}/purchase")->assertStatus(422);

    expect($profile->fresh()->coins)->toBe(1000);
});

it('Ownerは町のアイテムを登録でき、通貨は自動で学習ポイントになる', function () {
    $owner = Owner::factory()->create();

    $response = $this->actingAs($owner, 'owner')->postJson('/api/owner/shop-items', [
        'name' => '花だん',
        'price' => 20,
        'type' => 'decoration',
        'min_level' => 2,
        'meta' => ['asset_key' => 'flowerbed'],
    ]);

    $response->assertCreated();
    $this->assertDatabaseHas('shop_items', [
        'name' => '花だん',
        'type' => 'decoration',
        'currency' => 'point',
        'min_level' => 2,
    ]);
});

it('Ownerが町のアイテムを登録するとき、用意されていない絵の指定はエラーになる', function () {
    $owner = Owner::factory()->create();

    $this->actingAs($owner, 'owner')->postJson('/api/owner/shop-items', [
        'name' => '謎の建物',
        'price' => 20,
        'type' => 'decoration',
        'meta' => ['asset_key' => 'unknown_building'],
    ])->assertStatus(422);
});

it('プレイヤーが持っている町のアイテムは、Ownerでも削除できない', function () {
    $owner = Owner::factory()->create();
    $profile = createActiveProfile();
    $item = createDecoration();
    $profile->worldItems()->create(['shop_item_id' => $item->id]);

    $this->actingAs($owner, 'owner')
        ->deleteJson("/api/owner/shop-items/{$item->id}")
        ->assertStatus(422);

    expect(ShopItem::find($item->id))->not->toBeNull();
});

// Spra-worldの確定画像から足した25点(docs/design/2026-10-05-world-items-stage1-design.md)
it('品ぞろえ: シーダーの全アイテムの絵のキーが asset_keys にあり、2回流しても重複しない', function () {
    $this->seed(WorldItemSeeder::class);
    $first = ShopItem::query()->where('type', 'decoration')->count();
    $this->seed(WorldItemSeeder::class);

    expect(ShopItem::query()->where('type', 'decoration')->count())->toBe($first)->toBe(151); // ラン限定5点(タネ交換所)を含む
    foreach (ShopItem::query()->where('type', 'decoration')->get() as $item) {
        expect(config('world.asset_keys'))->toContain($item->assetKey());
    }
});

it('品ぞろえ: 新しい25点のうち、2×2は11点(小さな家の仲間5点を含む)・3×3は4点で、ほかは1マス', function () {
    $this->seed(WorldItemSeeder::class);
    $big = ['large_tree', 'greengrocer', 'fish_shop', 'meat_shop', 'produce_shop', 'stone_tower_hall', 'seed_storehouse', 'resident_cottage', 'leaf_cottage', 'blue_flower_cottage', 'forest_flower_house'];
    $large = ['chief_hall', 'windmill_garden', 'spru_mall', 'saku_mall'];
    $small = ['young_tree', 'pathside_flowers', 'pathside_stone', 'stream', 'vegetable_bed', 'broadleaf_tree', 'spring', 'leaf_lamp', 'wooden_bridge', 'woodland_torii'];

    foreach ($big as $key) {
        expect(ShopItem::query()->where('meta->asset_key', $key)->firstOrFail()->footprint())->toBe(2);
    }
    foreach ($large as $key) {
        expect(ShopItem::query()->where('meta->asset_key', $key)->firstOrFail()->footprint())->toBe(3);
    }
    foreach ($small as $key) {
        expect(ShopItem::query()->where('meta->asset_key', $key)->firstOrFail()->footprint())->toBe(1);
    }
});

it('Owner管理画面のアイテム一覧に、カテゴリ・大きさ・持っている人数が付く', function () {
    $owner = Owner::factory()->create();
    $profile = createActiveProfile();
    $bakery = ShopItem::create([
        'name' => 'パン屋', 'price' => 200, 'currency' => 'point', 'min_level' => 5,
        'type' => 'decoration', 'meta' => ['asset_key' => 'bakery'],
    ]);
    $profile->worldItems()->create(['shop_item_id' => $bakery->id]);
    $profile->worldItems()->create(['shop_item_id' => $bakery->id]);
    $potion = ShopItem::create(['name' => '回復薬', 'price' => 10, 'currency' => 'coin', 'type' => 'potion', 'meta' => ['heal' => 5]]);

    $rows = collect($this->actingAs($owner, 'owner')->getJson('/api/owner/shop-items')->assertOk()->json())->keyBy('id');

    expect($rows[$bakery->id])->toMatchArray(['category' => 'house', 'w' => 2, 'h' => 2, 'owned_count' => 2])
        ->and($rows[$potion->id])->toMatchArray(['category' => null, 'w' => null, 'h' => null, 'owned_count' => 0]);
});

it('小川3種は、お店に出ない・買えない。すでに持っている物は、そのまま町に置ける(町の水の地形化)', function () {
    $this->seed(WorldItemSeeder::class);
    $profile = createActiveProfile();
    $profile->update(['points' => 100000, 'level' => 10]);
    $retired = ShopItem::query()->whereIn('meta->asset_key', ['stream', 'stream_curve', 'stream_pool'])->get();

    expect($retired)->toHaveCount(3);
    $listed = collect($this->getJson('/api/shop')->assertOk()->json())->pluck('asset_key');
    foreach ($retired as $item) {
        expect($listed)->not->toContain($item->assetKey());
        $this->postJson("/api/shop/{$item->id}/purchase")->assertStatus(422);
    }
    // 小さな池・わき水の泉は、そのまま売る
    expect($listed)->toContain('spring');

    // 売り止めの前に買った物は、バッグにあり、置ける
    $owned = $profile->worldItems()->create(['shop_item_id' => $retired->first()->id]);
    $this->patchJson("/api/world/items/{$owned->id}", ['x' => 5, 'y' => 5])->assertOk();
});

it('売り止めのあとにシーダーを流し直しても、持っている小川・置いた小川は残り、売り止めのまま', function () {
    $this->seed(WorldItemSeeder::class);
    $profile = createActiveProfile();
    $stream = ShopItem::query()->where('meta->asset_key', 'stream')->firstOrFail();
    $owned = $profile->worldItems()->create(['shop_item_id' => $stream->id, 'x' => 5, 'y' => 5]);

    $this->seed(WorldItemSeeder::class);

    expect($owned->fresh()->shop_item_id)->toBe($stream->id)
        ->and($owned->fresh()->x)->toBe(5)
        ->and($stream->fresh()->meta['not_for_sale'])->toBeTrue();
});
