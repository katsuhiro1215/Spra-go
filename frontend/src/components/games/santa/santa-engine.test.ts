import { describe, expect, it } from "vitest";

import {
  buildCourse,
  comboMultiplier,
  createSanta,
  END_Z,
  GOOD_W,
  INVINCIBLE_MS,
  maxScore,
  moveLane,
  PERFECT_W,
  SLOW_FACTOR,
  SPEED_MAX,
  SPEED_START,
  TARGET_COUNT,
  baseSpeed,
  throwPresent,
  tick,
  type Lane,
  type SantaState,
} from "./santa-engine";

/** お手本の子: 近いじゃまものの段をよけて、とどけ先の真横でなげる。毎コマ 16ms */
function playIdeal(seed: number): SantaState {
  let s = createSanta(seed);
  let guard = 0;
  while (s.phase === "riding" && guard < 20000) {
    guard += 1;
    const row = s.obstacles.filter((o) => !o.passed && o.z - s.z < 26 && o.z - s.z > -1.5);
    if (row.length > 0 && row.some((o) => o.lane === s.lane)) {
      const blocked = new Set(row.map((o) => o.lane));
      const free = ([-1, 0, 1] as Lane[]).filter((l) => !blocked.has(l));
      const target = free.sort((a, b) => Math.abs(a - s.lane) - Math.abs(b - s.lane))[0];
      s = moveLane(s, target > s.lane ? 1 : -1);
    }
    const t = s.targets.find((x) => x.result === null);
    if (t && Math.abs(t.z - s.z) <= 0.4) s = throwPresent(s);
    s = tick(s, 16);
  }
  return s;
}

describe("道の作り", () => {
  it("同じ種なら同じ道", () => {
    expect(buildCourse(7)).toEqual(buildCourse(7));
  });
  it("とどけ先は24軒で、同じ側が3回続かない", () => {
    for (let seed = 1; seed <= 30; seed += 1) {
      const { targets } = buildCourse(seed);
      expect(targets).toHaveLength(TARGET_COUNT);
      for (let i = 2; i < targets.length; i += 1) {
        expect(targets[i].side === targets[i - 1].side && targets[i].side === targets[i - 2].side).toBe(false);
      }
    }
  });
  it("じゃまものの段は、かならず1レーンはあく", () => {
    for (let seed = 1; seed <= 30; seed += 1) {
      const rows = new Map<number, number>();
      for (const o of buildCourse(seed).obstacles) rows.set(o.row, (rows.get(o.row) ?? 0) + 1);
      for (const count of rows.values()) expect(count).toBeLessThanOrEqual(2);
    }
  });
  it("じゃまものの段は、とどけ先から離れている", () => {
    const { targets, obstacles } = buildCourse(3);
    for (const o of obstacles) for (const t of targets) expect(Math.abs(o.z - t.z)).toBeGreaterThan(20);
  });
});

describe("なげる", () => {
  const at = (z: number) => {
    const s = createSanta(1);
    return { ...s, z: s.targets[0].z + z };
  };
  it("真横でパーフェクト・少しずれてグッド・遠いとからぶり", () => {
    expect(throwPresent(at(PERFECT_W - 0.1)).perfect).toBe(1);
    expect(throwPresent(at(-(PERFECT_W + 0.5))).good).toBe(1);
    const far = throwPresent(at(GOOD_W + 3));
    expect(far.perfect + far.good).toBe(0);
    expect(far.lastThrow?.result).toBe("miss");
    expect(far.combo).toBe(0);
  });
  it("つづけてなげるにはクールダウンがある", () => {
    const first = throwPresent(at(0));
    expect(throwPresent(first)).toBe(first);
    let later = first;
    for (let i = 0; i < 4; i += 1) later = tick(later, 100);
    expect(throwPresent(later).throwCount).toBe(2);
  });
  it("コンボで点が増え、上限がある", () => {
    expect(comboMultiplier(1)).toBe(1);
    expect(comboMultiplier(6)).toBeCloseTo(1.5);
    expect(comboMultiplier(99)).toBe(2);
    const s = throwPresent(at(0));
    expect(s.score).toBe(100);
    expect(s.combo).toBe(1);
  });
  it("同じ家に2回は届けられない", () => {
    const s = throwPresent(at(0));
    const again = throwPresent(tick({ ...s, throwCooldownMs: 0 }, 1));
    expect(again.perfect).toBe(1);
  });
});

describe("進み方・ぶつかる", () => {
  it("速さは少しずつ上がり、上限がある", () => {
    expect(baseSpeed(0)).toBe(SPEED_START);
    expect(baseSpeed(60_000)).toBeGreaterThan(SPEED_START);
    expect(baseSpeed(10 ** 7)).toBe(SPEED_MAX);
  });
  it("ぶつかるとゆっくりになり、コンボが切れ、無敵になる。終わりにはならない", () => {
    let s = createSanta(1);
    const o = s.obstacles[0];
    s = { ...s, z: o.z - 0.5, lane: o.lane, combo: 5 };
    s = tick(s, 50);
    expect(s.hitCount).toBe(1);
    expect(s.combo).toBe(0);
    expect(s.slowMs).toBeGreaterThan(0);
    expect(s.invincibleMs).toBe(INVINCIBLE_MS);
    expect(s.phase).toBe("riding");
    const before = s.z;
    const next = tick(s, 50);
    expect(next.z - before).toBeLessThan(((baseSpeed(0) * 50) / 1000) * (SLOW_FACTOR + 0.05));
  });
  it("無敵のあいだは続けて当たらない", () => {
    let s = createSanta(1);
    const o = s.obstacles[0];
    s = { ...s, z: o.z - 0.5, lane: o.lane };
    s = tick(s, 50);
    s = { ...s, z: o.z - 0.2 };
    s = tick(s, 20);
    expect(s.hitCount).toBe(1);
  });
  it("のがした家はコンボが切れる", () => {
    let s = createSanta(1);
    s = { ...s, z: s.targets[0].z + GOOD_W + 1, combo: 3 };
    s = tick(s, 16);
    expect(s.missed).toBe(1);
    expect(s.combo).toBe(0);
  });
  it("レーンをかえてよけると、ナイスよけ", () => {
    let s = createSanta(1);
    const o = s.obstacles[0];
    s = { ...s, z: o.z - 8, lane: o.lane };
    s = moveLane(s, o.lane === 1 ? -1 : 1);
    s = { ...s, z: o.z + 0.9 };
    s = tick(s, 100);
    s = tick(s, 100);
    expect(s.dodgeCount).toBe(1);
    expect(s.hitCount).toBe(0);
  });
  it("レーンは端でとまる", () => {
    const s = createSanta(1);
    expect(moveLane(moveLane(s, 1), 1).lane).toBe(1);
    expect(moveLane(moveLane(s, -1), -1).lane).toBe(-1);
  });
});

describe("1回の遊び", () => {
  it("何もしなくても、ゴールに着いて終わる(ゲームオーバーがない)", () => {
    for (const seed of [1, 2, 3]) {
      let s = createSanta(seed);
      let guard = 0;
      while (s.phase === "riding" && guard < 30000) {
        s = tick(s, 16);
        guard += 1;
      }
      expect(s.phase).toBe("done");
      expect(s.z).toBe(END_Z);
      expect(s.missed).toBe(TARGET_COUNT);
      expect(s.elapsedMs).toBeLessThan(150_000);
    }
  });
  it("お手本の子は、どの道でも24軒ぜんぶパーフェクトで、1回もぶつからず、約90秒で着く", () => {
    for (let seed = 1; seed <= 40; seed += 1) {
      const s = playIdeal(seed);
      expect(s.phase).toBe("done");
      expect(s.perfect).toBe(TARGET_COUNT);
      expect(s.hitCount).toBe(0);
      expect(s.elapsedMs).toBeGreaterThan(70_000);
      expect(s.elapsedMs).toBeLessThan(110_000);
      expect(s.score).toBeLessThanOrEqual(maxScore());
    }
  });
});
