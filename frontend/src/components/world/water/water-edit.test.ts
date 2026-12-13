import { describe, expect, it } from "vitest";

import { applyEdit } from "../roads/road-edit";
import type { WorldLand } from "../types";
import { canDigAt, canFillAt, canUseWater, diffWaterStroke, withCustomWater } from "./water-edit";

/** docs/design/2026-12-08-town-water-design.md 3・6章 */

const land: WorldLand = {
  width: 8,
  height: 4,
  plots: [
    { key: "town", name: "はじまりの町", x: 0, y: 0, w: 4, h: 4, min_level: 1, ground: "grass", unlocked: true },
    { key: "bamboo", name: "竹林", x: 4, y: 0, w: 4, h: 4, min_level: 5, ground: "bamboo", unlocked: false },
  ],
  landmarks: [{ key: "torii", x: 3, y: 0 }],
  paths: [[0, 3]],
  custom_paths: [],
  blocked: [
    [3, 0],
    [0, 3],
    [2, 2], // 引いた水
  ],
  custom_water: [[2, 2]],
  water_max: 3,
  water_min_level: 3,
  water: [[3, 3]],
  spru: { x: 0, y: 3 },
};

const items = [{ id: 1, x: 1, y: 1, footprint: 1 }];

describe("水をつかえるレベル", () => {
  it("water_min_level(Lv3)から", () => {
    expect(canUseWater(land, 2)).toBe(false);
    expect(canUseWater(land, 3)).toBe(true);
  });

  it("サーバーが教えないときは Lv3", () => {
    expect(canUseWater({ ...land, water_min_level: undefined }, 3)).toBe(true);
    expect(canUseWater({ ...land, water_min_level: undefined }, 2)).toBe(false);
  });
});

describe("水を引けるか・消せるか", () => {
  it("開いた区画の陸の、何もないマスに引ける", () => {
    expect(canDigAt(land, items, 1, 0)).toBe(true);
  });

  it("地図の外・雲の区画・海・目印・もとの道・アイテム・自分の水の上には引けない", () => {
    expect(canDigAt(land, items, -1, 0)).toBe(false);
    expect(canDigAt(land, items, 4, 0)).toBe(false);
    expect(canDigAt(land, items, 3, 3)).toBe(false);
    expect(canDigAt(land, items, 3, 0)).toBe(false);
    expect(canDigAt(land, items, 0, 3)).toBe(false);
    expect(canDigAt(land, items, 1, 1)).toBe(false);
    expect(canDigAt(land, items, 2, 2)).toBe(false);
  });

  it("消せるのは、自分が引いた水だけ", () => {
    expect(canFillAt(land, 2, 2)).toBe(true);
    expect(canFillAt(land, 3, 3)).toBe(false); // 海
    expect(canFillAt(land, 1, 0)).toBe(false);
  });
});

describe("なぞった差分", () => {
  it("引く: 引けるマスだけを、重ならずに拾う", () => {
    const edit = diffWaterStroke(
      "draw",
      [
        [1, 0],
        [1, 0],
        [1, 1], // アイテム
        [2, 0],
      ],
      land,
      items,
    );
    expect(edit).toEqual({
      add: [
        [1, 0],
        [2, 0],
      ],
      remove: [],
    });
  });

  it("引く: 上限(water_max)をこえる分は捨てる(いま1マスあるので、あと2マス)", () => {
    const edit = diffWaterStroke(
      "draw",
      [
        [0, 0],
        [1, 0],
        [2, 0],
      ],
      land,
      items,
    );
    expect(edit.add).toEqual([
      [0, 0],
      [1, 0],
    ]);
  });

  it("消す: 自分が引いた水だけ。ほかは捨てる。上限は関係ない", () => {
    const full = { ...land, water_max: 1 };
    expect(
      diffWaterStroke(
        "erase",
        [
          [2, 2],
          [1, 0],
        ],
        full,
        items,
      ),
    ).toEqual({ add: [], remove: [[2, 2]] });
  });
});

describe("町の土地に当てる", () => {
  it("custom_water と blocked が更新され、海・道・目印はそのまま", () => {
    const next = withCustomWater(land, [
      [1, 0],
      [1, 2],
    ]);
    expect(next.custom_water).toEqual([
      [1, 0],
      [1, 2],
    ]);
    expect(next.blocked).toEqual([
      [3, 0],
      [0, 3],
      [1, 0],
      [1, 2],
    ]);
    expect(next.water).toEqual([[3, 3]]);
    expect(next.paths).toEqual([[0, 3]]);
  });

  it("applyEdit(道と共通)で引いて、消せる", () => {
    const added = applyEdit(land.custom_water ?? [], { add: [[1, 0]], remove: [] });
    expect(added).toEqual([
      [2, 2],
      [1, 0],
    ]);
    expect(applyEdit(added, { add: [], remove: [[2, 2]] })).toEqual([[1, 0]]);
  });
});
