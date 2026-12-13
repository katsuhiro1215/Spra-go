import { tileKey } from "../iso";
import { isOpenTile, occupiedTiles } from "../land";
import type { Edit } from "../roads/road-edit";
import type { Tile, WorldItem, WorldLand } from "../types";

/**
 * 町の水を引く・消すときの、画面を描かない計算(docs/design/2026-12-08-town-water-design.md 3・6章)。
 * 引ける場所の決まりは、サーバー(`WorldWater::apply`)と同じ。サーバーが最後に決める。
 * なぞる線・もどす・やりなおすは、道(`../roads/road-edit.ts`)のものをそのまま使う
 */

type Placed = Pick<WorldItem, "id" | "x" | "y" | "footprint">;

/** 水の上限(サーバーが教えないときの値。config/world.php の water_tool.max と同じ) */
export const DEFAULT_WATER_MAX = 100;
/** 水をつかえるレベル(サーバーが教えないときの値。config/world.php の water_tool.min_level と同じ) */
export const DEFAULT_WATER_MIN_LEVEL = 3;

/** 水の道具が使えるか */
export function canUseWater(land: WorldLand, level: number): boolean {
  return level >= (land.water_min_level ?? DEFAULT_WATER_MIN_LEVEL);
}

/** 引けるか: 開いた区画の陸で、目印・道・水(置けないマス)・アイテムのないマス。自分の水も、blocked に入っている */
export function canDigAt(land: WorldLand, items: Placed[], x: number, y: number): boolean {
  if (x < 0 || y < 0 || x >= land.width || y >= land.height) return false;
  if (!isOpenTile(land, x, y)) return false;
  if (land.blocked.some(([bx, by]) => bx === x && by === y)) return false;
  return !occupiedTiles(items, null).has(tileKey(x, y));
}

/** 消せるか: 自分が引いた水だけ */
export function canFillAt(land: WorldLand, x: number, y: number): boolean {
  return (land.custom_water ?? []).some(([wx, wy]) => wx === x && wy === y);
}

export type WaterTool = "draw" | "erase";

/** なぞったマスから、サーバーに送る差分を作る(重なりなし。引けない・消せないマス、上限をこえる分は捨てる) */
export function diffWaterStroke(tool: WaterTool, tiles: Tile[], land: WorldLand, items: Placed[]): Edit {
  const seen = new Set<string>();
  const picked: Tile[] = [];
  const occupied = occupiedTiles(items, null);
  const room = (land.water_max ?? DEFAULT_WATER_MAX) - (land.custom_water?.length ?? 0);
  for (const [x, y] of tiles) {
    const key = tileKey(x, y);
    if (seen.has(key)) continue;
    seen.add(key);
    const ok = tool === "draw" ? canDigAt(land, items, x, y) && !occupied.has(key) : canFillAt(land, x, y);
    if (ok && (tool === "erase" || picked.length < room)) picked.push([x, y]);
  }
  return tool === "draw" ? { add: picked, remove: [] } : { add: [], remove: picked };
}

/** 水を、町の土地(land)に当てる: custom_water と blocked を同じように更新する。海の water と、道・目印はそのまま */
export function withCustomWater(land: WorldLand, custom: Tile[]): WorldLand {
  const old = new Set((land.custom_water ?? []).map(([x, y]) => tileKey(x, y)));
  const base = land.blocked.filter(([x, y]) => !old.has(tileKey(x, y)));
  return { ...land, custom_water: custom, blocked: [...base, ...custom] };
}
