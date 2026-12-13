// 川と池の見分け(docs/design/2026-12-08-town-water-design.md 3-4・4章)。
// 保存するのは「どのマスが水か」だけ。描くたびに、形から決める: 水だけの2×2のかたまりに入るマスは池、それ以外は川。
// 画面を描かない計算なので、テストしやすい。

import type { Tile } from "../types";

type Dir = [number, number];

/** 川のマスの流れの線。line は軸の向き、arc は角を回る(a と b の向きのあいだ)。null は線なし(分かれ道) */
export type Flow = { type: "line"; axis: Dir } | { type: "arc"; a: Dir; b: Dir } | null;

export type RiverTile = { x: number; y: number; flow: Flow };

const NEIGHBORS: Dir[] = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
];

const SQUARES: Dir[] = [
  [0, 0],
  [-1, 0],
  [0, -1],
  [-1, -1],
];

const key = (x: number, y: number) => `${x},${y}`;

/**
 * 引いた水(water)のうち、川のマス(池のマスは含まない)と、それぞれの流れの線。
 * 自然の池(natural)も、となりの水・2×2のかたまりとして数える(1つの形として塗るため)。川として返すのは、引いた水だけ
 */
export function riverTiles(water: readonly Tile[], natural: readonly Tile[] = []): RiverTile[] {
  const has = new Set([...water, ...natural].map(([x, y]) => key(x, y)));
  const isWater = (x: number, y: number) => has.has(key(x, y));

  // そのマスを含む2×2の4通りのうち、1つでも全部が水なら池
  const inPond = (x: number, y: number) =>
    SQUARES.some(([dx, dy]) => {
      const x0 = x + dx;
      const y0 = y + dy;
      return isWater(x0, y0) && isWater(x0 + 1, y0) && isWater(x0, y0 + 1) && isWater(x0 + 1, y0 + 1);
    });

  const rivers: RiverTile[] = [];
  for (const [x, y] of water) {
    if (inPond(x, y)) continue;
    const around = NEIGHBORS.filter(([dx, dy]) => isWater(x + dx, y + dy));
    // 1マスだけの水は、池と同じ扱い
    if (around.length === 0) continue;
    rivers.push({ x, y, flow: flowOf(around) });
  }
  return rivers;
}

function flowOf(around: Dir[]): Flow {
  if (around.length === 1) return { type: "line", axis: around[0] };
  if (around.length === 2) {
    const [a, b] = around;
    // 向かい合う2方向(まっすぐ)
    if (a[0] + b[0] === 0 && a[1] + b[1] === 0) return { type: "line", axis: a };
    return { type: "arc", a, b };
  }
  return null;
}
