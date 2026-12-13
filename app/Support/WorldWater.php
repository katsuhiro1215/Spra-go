<?php

namespace App\Support;

use App\Models\ProfileWater;
use App\Models\UserProfile;
use Illuminate\Support\Facades\DB;

/**
 * 自分で引く町の水(docs/design/2026-12-08-town-water-design.md 3・5章)。
 * 引けるのは、Lv3から。開いた区画の陸のマスで、目印・もとの道・自分の道・アイテム・自分の水がないところ。
 * 消せるのは自分が引いた水だけ。追加も削除も、全部通るか全部通らないか。
 */
class WorldWater
{
    /** @return list<array{0: int, 1: int}> 引いた水(引いた順) */
    public static function tiles(UserProfile $profile): array
    {
        return $profile->waters()->orderBy('id')->get(['x', 'y'])->map(fn (ProfileWater $r) => [$r->x, $r->y])->all();
    }

    public static function has(UserProfile $profile, int $x, int $y): bool
    {
        return $profile->waters()->where('x', $x)->where('y', $y)->exists();
    }

    /**
     * @param  list<array{0: int, 1: int}>  $add
     * @param  list<array{0: int, 1: int}>  $remove
     * @return list<array{0: int, 1: int}> いまの全部
     */
    public static function apply(UserProfile $active, array $add, array $remove): array
    {
        return DB::transaction(function () use ($active, $add, $remove) {
            // 同時に引いても数・重なりが崩れないよう、プロフィールをロックしてから調べる。
            // 道と水の両方が同じマスに入らないのは、書く側が必ず「このロック → もう一方の集合を読む」の順だから成り立つ。
            // ロックの前に、道・水を読まないこと(順番を変えると、同時の書き込みですり抜ける)
            $profile = UserProfile::query()->whereKey($active->id)->lockForUpdate()->firstOrFail();
            $key = fn (array $t) => "{$t[0]},{$t[1]}";
            $existing = collect(self::tiles($profile))->mapWithKeys(fn (array $t) => [$key($t) => $t]);
            $removing = collect($remove)->mapWithKeys(fn (array $t) => [$key($t) => $t]);
            $adding = collect($add)->mapWithKeys(fn (array $t) => [$key($t) => $t]);

            abort_if($adding->isNotEmpty() && $profile->level < (int) config('world.water_tool.min_level'), 422, '水は、レベル'.config('world.water_tool.min_level').'から引けるよ。');

            foreach ($removing as $k => $t) {
                abort_unless($existing->has($k), 422, 'そこには、あなたの水がないよ。');
            }

            $occupied = WorldPlacement::occupied($profile, 0);
            $roadSet = collect(WorldRoads::tiles($profile))->mapWithKeys(fn (array $t) => [$key($t) => true]);
            foreach ($adding as $k => $t) {
                [$x, $y] = $t;
                abort_unless(WorldLand::inBounds($x, $y), 422, 'そこには、水をひけないよ。');
                abort_unless(WorldLand::isOpen($x, $y, $profile->level), 422, 'まだ雲に隠れているよ。');
                abort_if(WorldLand::isBlocked($x, $y), 422, 'そこには、水をひけないよ。');
                abort_if($roadSet->has($k), 422, 'そこには、あなたの引いた道があるよ。');
                abort_if($existing->has($k) || $removing->has($k), 422, 'そこには、もう水があるよ。');
                abort_if(isset($occupied[$k]), 422, 'アイテムがあるところには、水をひけないよ。');
            }

            abort_if($existing->count() - $removing->count() + $adding->count() > (int) config('world.water_tool.max'), 422, 'これ以上、水はひけないよ。');

            if ($removing->isNotEmpty()) {
                $profile->waters()->where(function ($q) use ($removing) {
                    foreach ($removing as $t) {
                        $q->orWhere(fn ($w) => $w->where('x', $t[0])->where('y', $t[1]));
                    }
                })->delete();
            }
            foreach ($adding as $t) {
                $profile->waters()->create(['x' => $t[0], 'y' => $t[1]]);
            }

            return self::tiles($profile);
        });
    }
}
