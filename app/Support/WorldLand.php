<?php

namespace App\Support;

use App\Models\UserProfile;

/**
 * 土地(docs/design/2026-09-27-spru-wave-e-design.md 3-1)。形は全員同じで設定ファイルに持ち、
 * 人によって違うのは、レベルでどこまで開いているかだけ。
 */
class WorldLand
{
    /** @return list<array{key: string, name: string, x: int, y: int, w: int, h: int, min_level: int, ground: string}> */
    public static function plots(): array
    {
        return config('world.land.plots');
    }

    public static function width(): int
    {
        return max(array_map(fn (array $plot) => $plot['x'] + $plot['w'], self::plots()));
    }

    public static function height(): int
    {
        return max(array_map(fn (array $plot) => $plot['y'] + $plot['h'], self::plots()));
    }

    /** @return array{key: string, name: string, x: int, y: int, w: int, h: int, min_level: int, ground: string}|null マスが入っている区画 */
    public static function plotAt(int $x, int $y): ?array
    {
        foreach (self::plots() as $plot) {
            if ($x >= $plot['x'] && $x < $plot['x'] + $plot['w'] && $y >= $plot['y'] && $y < $plot['y'] + $plot['h']) {
                return $plot;
            }
        }

        return null;
    }

    /** @return list<array{0: int, 1: int}> 海のマス(陸の四隅を欠いた海岸線。地図の外と同じ) */
    public static function water(): array
    {
        $tiles = [];
        foreach (config('world.land.water', []) as [$x, $y, $w, $h]) {
            for ($dy = 0; $dy < $h; $dy++) {
                for ($dx = 0; $dx < $w; $dx++) {
                    $tiles[] = [$x + $dx, $y + $dy];
                }
            }
        }

        return $tiles;
    }

    public static function isWater(int $x, int $y): bool
    {
        return in_array([$x, $y], self::water(), true);
    }

    /** 地図の中か(どれかの区画に入っていて、海ではないか) */
    public static function inBounds(int $x, int $y): bool
    {
        return self::plotAt($x, $y) !== null && ! self::isWater($x, $y);
    }

    public static function isOpen(int $x, int $y, int $level): bool
    {
        $plot = self::plotAt($x, $y);

        return $plot !== null && ! self::isWater($x, $y) && $level >= $plot['min_level'];
    }

    /** @return list<string> */
    public static function openPlotKeys(int $level): array
    {
        return array_values(array_map(
            fn (array $plot) => $plot['key'],
            array_filter(self::plots(), fn (array $plot) => $level >= $plot['min_level']),
        ));
    }

    /**
     * 開いたが、まだ祝っていない区画(最初から開いている区画は祝わない。必要レベルの低い順)
     *
     * @param  list<string>  $seen
     * @return list<string>
     */
    public static function newPlotKeys(int $level, array $seen): array
    {
        $plots = array_filter(
            self::plots(),
            fn (array $plot) => $plot['min_level'] > 1 && $level >= $plot['min_level'] && ! in_array($plot['key'], $seen, true),
        );
        usort($plots, fn (array $a, array $b) => $a['min_level'] <=> $b['min_level']);

        return array_map(fn (array $plot) => $plot['key'], $plots);
    }

    /** @return list<array{key: string, x: int, y: int, footprint?: int}> 全区画の目印(決まった目印 + 自然の景色)。footprint(N×Nマス)がなければ1マス */
    public static function landmarks(): array
    {
        return [...config('world.land.landmarks'), ...self::scenery()];
    }

    /**
     * 新しい区画の自然の景色(置けない飾り。docs/design/2026-10-19-town-land-design.md 3-3)。
     * 区画の面積の約 density に、マスの座標から決まる位置(何度呼んでも同じ)。道・区画のふち1マス・海には置かない
     *
     * @return list<array{key: string, x: int, y: int}>
     */
    public static function scenery(): array
    {
        $config = config('world.land.scenery');
        if (! $config) {
            return [];
        }
        $signature = md5(json_encode([$config, config('world.land.plots'), config('world.land.paths'), config('world.land.water')]));
        static $cache = [];
        if (isset($cache[$signature])) {
            return $cache[$signature];
        }

        $paths = array_flip(array_map(fn (array $t) => "{$t[0]},{$t[1]}", self::paths()));
        $water = array_flip(array_map(fn (array $t) => "{$t[0]},{$t[1]}", self::water()));
        $keys = $config['keys'];
        $limit = (int) round($config['density'] * 10000);
        $out = [];
        foreach (self::plots() as $plot) {
            if (! in_array($plot['key'], $config['plots'], true)) {
                continue;
            }
            for ($y = $plot['y'] + 1; $y < $plot['y'] + $plot['h'] - 1; $y++) {
                for ($x = $plot['x'] + 1; $x < $plot['x'] + $plot['w'] - 1; $x++) {
                    $tile = "{$x},{$y}";
                    if (isset($paths[$tile]) || isset($water[$tile])) {
                        continue;
                    }
                    $hash = crc32("scenery:{$x}:{$y}");
                    if ($hash % 10000 < $limit) {
                        $out[] = ['key' => $keys[intdiv($hash, 10000) % count($keys)], 'x' => $x, 'y' => $y];
                    }
                }
            }
        }

        return $cache[$signature] = $out;
    }

    /** @return list<array{0: int, 1: int}> 全区画の道 */
    public static function paths(): array
    {
        return config('world.land.paths');
    }

    /** @return list<array{0: int, 1: int}> 目印と道のマス(置けないマス。全区画) */
    public static function blocked(): array
    {
        $tiles = [];
        foreach (self::landmarks() as $landmark) {
            $size = $landmark['footprint'] ?? 1;
            for ($dy = 0; $dy < $size; $dy++) {
                for ($dx = 0; $dx < $size; $dx++) {
                    $tiles[] = [$landmark['x'] + $dx, $landmark['y'] + $dy];
                }
            }
        }

        foreach (self::paths() as [$x, $y]) {
            $tiles[] = [$x, $y];
        }

        return array_values(array_unique($tiles, SORT_REGULAR));
    }

    public static function isBlocked(int $x, int $y): bool
    {
        return in_array([$x, $y], self::blocked(), true);
    }

    /** 町のAPIに出す土地。区画は雲の区画も含めてすべて、目印・道・置けないマスは開いた区画のものだけ */
    public static function toArray(int $level, ?UserProfile $profile = null): array
    {
        $open = fn (int $x, int $y) => self::isOpen($x, $y, $level);
        // 自分で引いた道は、もとの道と同じに、paths と blocked(置けない)に入れる。引いた道だけの一覧は custom_paths
        $custom = $profile ? array_values(array_filter(WorldRoads::tiles($profile), fn (array $t) => $open($t[0], $t[1]))) : [];
        $customWater = $profile ? array_values(array_filter(WorldWater::tiles($profile), fn (array $t) => $open($t[0], $t[1]))) : [];

        return [
            'width' => self::width(),
            'height' => self::height(),
            'plots' => array_map(fn (array $plot) => [...$plot, 'unlocked' => $level >= $plot['min_level']], self::plots()),
            'landmarks' => array_values(array_filter(self::landmarks(), fn (array $l) => $open($l['x'], $l['y']))),
            'paths' => [...array_values(array_filter(self::paths(), fn (array $t) => $open($t[0], $t[1]))), ...$custom],
            'custom_paths' => $custom,
            'roads_max' => (int) config('world.roads.max'),
            'custom_water' => $customWater,
            'water_max' => (int) config('world.water_tool.max'),
            'water_min_level' => (int) config('world.water_tool.min_level'),
            'blocked' => [...array_values(array_filter(self::blocked(), fn (array $t) => $open($t[0], $t[1]))), ...$custom, ...$customWater],
            'water' => self::water(),
            'spru' => config('world.land.spru'),
        ];
    }
}
