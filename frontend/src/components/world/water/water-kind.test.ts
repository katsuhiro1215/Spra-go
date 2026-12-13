import { describe, expect, it } from "vitest";

import { riverTiles } from "./water-kind";

const at = (rivers: ReturnType<typeof riverTiles>, x: number, y: number) => rivers.find((r) => r.x === x && r.y === y);

describe("川と池の見分け", () => {
  it("1マスだけの水は、池の扱い(川に出ない)", () => {
    expect(riverTiles([[5, 5]])).toEqual([]);
  });

  it("2×2のかたまりは、全部池", () => {
    expect(riverTiles([[2, 2], [3, 2], [2, 3], [3, 3]])).toEqual([]);
  });

  it("細くつながった水は川。端はその向き、まっすぐは軸の向き", () => {
    const rivers = riverTiles([[1, 4], [2, 4], [3, 4]]);
    expect(at(rivers, 1, 4)?.flow).toEqual({ type: "line", axis: [1, 0] });
    expect(at(rivers, 2, 4)?.flow).toEqual({ type: "line", axis: [1, 0] });
    expect(at(rivers, 3, 4)?.flow).toEqual({ type: "line", axis: [-1, 0] });
  });

  it("直角に曲がるマスは弧、分かれ道は線なし", () => {
    const bend = riverTiles([[1, 1], [2, 1], [2, 2]]);
    expect(at(bend, 2, 1)?.flow).toEqual({ type: "arc", a: [0, 1], b: [-1, 0] });
    const fork = riverTiles([[2, 2], [1, 2], [3, 2], [2, 1]]);
    expect(at(fork, 2, 2)).toEqual({ x: 2, y: 2, flow: null });
  });

  it("川の途中の2×2は池になり、そこだけ川から外れる。つながる川は残る", () => {
    const rivers = riverTiles([[0, 0], [1, 0], [2, 0], [2, 1], [3, 0], [3, 1], [4, 0]]);
    expect(at(rivers, 2, 0)).toBeUndefined();
    expect(at(rivers, 3, 1)).toBeUndefined();
    expect(at(rivers, 0, 0)).toBeDefined();
    expect(at(rivers, 4, 0)).toBeDefined();
  });

  it("縦の川は、軸が縦。十字は分かれ道(線なし)。斜めだけのつながりは、つながらない", () => {
    const vertical = riverTiles([[3, 1], [3, 2], [3, 3]]);
    expect(at(vertical, 3, 2)?.flow).toEqual({ type: "line", axis: [0, -1] });
    const cross = riverTiles([[2, 2], [1, 2], [3, 2], [2, 1], [2, 3]]);
    expect(at(cross, 2, 2)).toEqual({ x: 2, y: 2, flow: null });
    expect(riverTiles([[1, 1], [2, 2]])).toEqual([]);
  });

  it("自然の池のとなりは、となりの水として数える。自然の池と合わせて2×2になれば池。川として返すのは引いた水だけ", () => {
    // 自然の池(4,4)に、東から注ぐ川(5,4)(6,4)
    const rivers = riverTiles([[5, 4], [6, 4]], [[4, 4]]);
    expect(rivers.map((r) => [r.x, r.y])).toEqual([[5, 4], [6, 4]]);
    expect(at(rivers, 5, 4)?.flow).toEqual({ type: "line", axis: [1, 0] });
    // 自然の池(4,4)(4,5)(5,5)と合わせて 2×2 になる(5,4)は、池
    expect(riverTiles([[5, 4]], [[4, 4], [4, 5], [5, 5]])).toEqual([]);
  });
});
