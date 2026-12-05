import { describe, expect, it } from "vitest";

import {
  buildCourse,
  comboMultiplier,
  createSanta,
  FIELD_HALF,
  FINISH_Z,
  GOOD_R,
  HOUSE_R,
  INVINCIBLE_MS,
  MAX_HEADING,
  MAX_OBSTACLES,
  MAX_RUN_MS,
  PERFECT_R,
  POINTS,
  SLED_R,
  SLOW_FACTOR,
  SPEED_MAX,
  SPEED_START,
  TARGET_COUNT,
  baseSpeed,
  guideTarget,
  maxScore,
  scoreBounds,
  setSteer,
  throwPresent,
  tick,
  type PathPoint,
  type SantaState,
} from "./santa-engine";

/** お手本の道筋の、ある z での x(道筋は z が増える一方なので、z から x が決まる) */
function pathX(path: PathPoint[], z: number): number {
  for (let i = 1; i < path.length; i += 1) {
    if (z <= path[i].z) {
      const a = path[i - 1];
      const b = path[i];
      const t = b.z === a.z ? 0 : (z - a.z) / (b.z - a.z);
      return a.x + (b.x - a.x) * t;
    }
  }
  return path[path.length - 1].x;
}

/** お手本の子: 道筋のほんの少し先をねらって曲がり、とどけ先の真横でなげる。毎コマ 16ms */
function playIdeal(seed: number): SantaState {
  let s = createSanta(seed);
  let guard = 0;
  while (s.phase === "riding" && guard < 20000) {
    guard += 1;
    const lookZ = s.z + 3;
    const want = Math.atan2(pathX(s.path, lookZ) - s.x, lookZ - s.z);
    const diff = want - s.heading;
    s = setSteer(s, Math.abs(diff) < 0.02 ? 0 : diff > 0 ? 1 : -1);
    const t = s.targets.find((x) => x.result === null);
    if (t && s.z >= t.z - 0.3) s = throwPresent(s);
    s = tick(s, 16);
  }
  return s;
}

function run(s: SantaState, ms: number, step = 16): SantaState {
  let cur = s;
  for (let t = 0; t < ms; t += step) cur = tick(cur, step);
  return cur;
}

describe("坂の町の作り", () => {
  it("同じ種なら同じ町", () => {
    expect(buildCourse(7)).toEqual(buildCourse(7));
  });
  it("とどけ先は24軒で、広場の中にあり、坂を下る順にならぶ", () => {
    for (let seed = 1; seed <= 30; seed += 1) {
      const { targets } = buildCourse(seed);
      expect(targets).toHaveLength(TARGET_COUNT);
      targets.forEach((t, i) => {
        expect(Math.abs(t.x)).toBeLessThan(FIELD_HALF - 3);
        if (i > 0) expect(t.z).toBeGreaterThan(targets[i - 1].z + 25);
      });
    }
  });
  it("お手本の道筋は、となりへ横にずれる幅が60度の向きで曲がれる範囲におさまる", () => {
    for (let seed = 1; seed <= 30; seed += 1) {
      const { path } = buildCourse(seed);
      for (let i = 1; i < path.length; i += 1) {
        const dz = path[i].z - path[i - 1].z;
        const dx = Math.abs(path[i].x - path[i - 1].x);
        expect(dz).toBeGreaterThan(0);
        expect(Math.atan2(dx, dz)).toBeLessThan(MAX_HEADING - 0.1);
      }
    }
  });
  it("家・じゃまものは、お手本の道筋のまわりにも、スタートのまわりにも、置かれない", () => {
    for (let seed = 1; seed <= 30; seed += 1) {
      const { houses, obstacles, path } = buildCourse(seed);
      const distance = (x: number, z: number) => {
        let best = Infinity;
        for (let i = 1; i < path.length; i += 1) {
          const a = path[i - 1];
          const b = path[i];
          const dx = b.x - a.x;
          const dz = b.z - a.z;
          const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz)));
          best = Math.min(best, Math.hypot(x - (a.x + t * dx), z - (a.z + t * dz)));
        }
        return best;
      };
      for (const h of houses) {
        expect(distance(h.x, h.z)).toBeGreaterThanOrEqual(5 + HOUSE_R);
        expect(h.z).toBeGreaterThanOrEqual(30);
      }
      for (const o of obstacles) {
        expect(distance(o.x, o.z)).toBeGreaterThanOrEqual(5 + o.r);
        expect(o.z).toBeGreaterThanOrEqual(30);
      }
    }
  });
  it("じゃまものは上限以下で、坂の下ほど多い", () => {
    let upper = 0;
    let lower = 0;
    for (let seed = 1; seed <= 30; seed += 1) {
      const { obstacles } = buildCourse(seed);
      expect(obstacles.length).toBeLessThanOrEqual(MAX_OBSTACLES);
      expect(obstacles.length).toBeGreaterThan(30);
      for (const o of obstacles) {
        if (o.z > FINISH_Z / 2) upper += 1;
        else lower += 1;
      }
    }
    expect(upper).toBeGreaterThan(lower);
  });
  it("物どうしが重ならない", () => {
    for (let seed = 1; seed <= 20; seed += 1) {
      const { targets, houses, obstacles } = buildCourse(seed);
      const all = [
        ...targets.map((t) => ({ x: t.x, z: t.z, r: HOUSE_R })),
        ...houses.map((t) => ({ x: t.x, z: t.z, r: HOUSE_R })),
        ...obstacles.map((t) => ({ x: t.x, z: t.z, r: t.r })),
      ];
      for (let i = 0; i < all.length; i += 1) {
        for (let j = i + 1; j < all.length; j += 1) {
          expect(Math.hypot(all[i].x - all[j].x, all[i].z - all[j].z)).toBeGreaterThanOrEqual(all[i].r + all[j].r + 2.9);
        }
      }
    }
  });
});

describe("曲がる・進む", () => {
  it("押していなければ、まっすぐ進む", () => {
    const s = run(createSanta(1), 1000);
    expect(s.x).toBe(0);
    expect(s.z).toBeGreaterThan(SPEED_START * 0.95);
  });
  it("右を押している間、向きが右へ回り、60度でとまる", () => {
    let s = setSteer(createSanta(1), 1);
    s = run(s, 300);
    expect(s.heading).toBeGreaterThan(0.3);
    s = run(s, 2000);
    expect(s.heading).toBeCloseTo(MAX_HEADING, 5);
    expect(s.x).toBeGreaterThan(0);
  });
  it("左も同じ。放すと、ゆっくりまっすぐに戻る", () => {
    let s = run(setSteer(createSanta(1), -1), 500);
    const turned = s.heading;
    expect(turned).toBeLessThan(0);
    s = run(setSteer(s, 0), 300);
    expect(s.heading).toBeGreaterThan(turned);
    s = run(s, 3000);
    expect(s.heading).toBe(0);
  });
  it("広場のはしでとまり、おっとっとにはならない", () => {
    // スタートのまわりには物がないので、右へ向けつづけてもはしまで行ける(z がのびる前に)
    const s = run(setSteer(createSanta(3), 1), 3000, 16);
    expect(Math.abs(s.x)).toBeLessThanOrEqual(FIELD_HALF - SLED_R + 1e-9);
  });
  it("だんだん速くなり、上限がある", () => {
    expect(baseSpeed(0)).toBe(SPEED_START);
    expect(baseSpeed(60000)).toBeGreaterThan(SPEED_START);
    expect(baseSpeed(1e9)).toBe(SPEED_MAX);
  });
});

describe("なげる", () => {
  /** 家の横の位置に、ソリをおく(物はどかして、判定だけを見る) */
  function at(dx: number, dz: number, seed = 1): SantaState {
    const s = createSanta(seed);
    const t = s.targets[0];
    return { ...s, obstacles: [], houses: [], x: t.x + dx, z: t.z + dz };
  }
  it("内側の輪でパーフェクト", () => {
    const s = throwPresent(at(-6, 0));
    expect(s.perfect).toBe(1);
    expect(s.targets[0].result).toBe("perfect");
    expect(s.score).toBe(POINTS.perfect);
    expect(s.lastThrow?.targetIndex).toBe(0);
  });
  it("外側の輪でグッド、外ならからぶり(点も数も変わらない)", () => {
    const good = throwPresent(at(-(PERFECT_R + 1), 0));
    expect(good.good).toBe(1);
    expect(good.score).toBe(POINTS.good);
    const miss = throwPresent(at(-(GOOD_R + 1), 0));
    expect(miss.perfect + miss.good).toBe(0);
    expect(miss.lastThrow?.result).toBe("miss");
    expect(miss.lastThrow?.targetIndex).toBeNull();
    expect(miss.targets[0].result).toBeNull();
    expect(miss.score).toBe(0);
  });
  it("前後はなれていても、距離で決まる", () => {
    expect(throwPresent(at(0, -(PERFECT_R - 0.5))).perfect).toBe(1);
    expect(throwPresent(at(0, -(PERFECT_R + 1))).good).toBe(1);
  });
  it("家の左右(向きから見て)が記録され、絵の反転に使える", () => {
    const left = throwPresent({ ...at(6, 0), heading: 0 });
    expect(left.lastThrow?.rel).toBe(-1);
    const right = throwPresent({ ...at(-6, 0), heading: 0 });
    expect(right.lastThrow?.rel).toBe(1);
  });
  it("つづけて届けるとコンボ倍率が上がる", () => {
    let s = at(-6, 0);
    s = throwPresent(s);
    const t1 = s.targets[1];
    s = { ...s, throwCooldownMs: 0, x: t1.x - 6, z: t1.z };
    s = throwPresent(s);
    expect(s.combo).toBe(2);
    expect(s.score).toBe(POINTS.perfect + Math.round(POINTS.perfect * comboMultiplier(2)));
  });
  it("同じ家に2回は届かない・なげる間かくがある", () => {
    const s = throwPresent(at(-6, 0));
    expect(throwPresent(s)).toBe(s); // まだ間かく中
    const again = throwPresent({ ...s, throwCooldownMs: 0 });
    expect(again.perfect).toBe(1);
    expect(again.targets[0].result).toBe("perfect");
  });
  it("いちばん近い家をねらう", () => {
    const s0 = at(-6, 0);
    const t1 = s0.targets[1];
    // 家1のそばに立つ。家0はまだ結果がなくても、家1のほうが近い
    const s = throwPresent({ ...s0, x: t1.x - 6, z: t1.z });
    expect(s.lastThrow?.targetIndex).toBe(1);
  });
});

describe("とどかなかった・ぶつかる・よける", () => {
  it("とどけ先を追いこしたら、とどかなかった(コンボが切れる)", () => {
    let s: SantaState = { ...createSanta(1), obstacles: [], houses: [], combo: 3 };
    s = { ...s, x: 0, z: s.targets[0].z + 11.5 };
    s = tick(s, 16);
    expect(s.missed).toBe(0);
    s = { ...s, z: s.targets[0].z + 12.2, x: 0 };
    s = tick(s, 16);
    expect(s.targets[0].result).toBe("missed");
    expect(s.missed).toBe(1);
    expect(s.combo).toBe(0);
  });
  it("じゃまものにぶつかると、ゆっくりになり、コンボが切れ、しばらくぶつからない", () => {
    const base = createSanta(1);
    const o = base.obstacles[0];
    let s: SantaState = { ...base, houses: [], x: o.x, z: o.z - 0.5, combo: 4 };
    const slowBefore = s.slowMs;
    s = tick(s, 16);
    expect(s.hitCount).toBe(1);
    expect(s.combo).toBe(0);
    expect(slowBefore).toBe(0);
    expect(s.slowMs).toBeGreaterThan(0);
    expect(s.invincibleMs).toBeGreaterThan(INVINCIBLE_MS - 20);
    // ゆっくり中は、ふつうの速さの SLOW_FACTOR 倍
    const z0 = s.z;
    const next = tick(s, 16);
    expect(next.z - z0).toBeCloseTo((baseSpeed(s.elapsedMs) * SLOW_FACTOR * 16) / 1000, 3);
    // ぶつからない時間は、おなじじゃまものにもう一度ぶつかっても数えない
    expect(next.hitCount).toBe(1);
  });
  it("家は通りぬけられない(外へ押し出されて、ぶつかる)", () => {
    const base = createSanta(1);
    const h = base.targets[0];
    const s = tick({ ...base, obstacles: [], houses: [], x: h.x, z: h.z - 2 }, 16);
    expect(Math.hypot(s.x - h.x, s.z - h.z)).toBeGreaterThanOrEqual(HOUSE_R + SLED_R - 1e-6);
    expect(s.hitCount).toBe(1);
  });
  it("じゃまもののすぐ横をぬけると、ナイスよけ(+10)", () => {
    const base = createSanta(1);
    const o = base.obstacles[0];
    // すき間 0.8 の位置を、まっすぐ通りすぎる
    let s: SantaState = { ...base, houses: [], x: o.x + o.r + SLED_R + 0.8, z: o.z - 3 };
    s = run(s, 600, 16);
    expect(s.hitCount).toBe(0);
    expect(s.dodgeCount).toBe(1);
    expect(s.score).toBe(POINTS.dodge);
  });
  it("遠くをぬけても、ぶつかったときも、ナイスよけにはならない", () => {
    const base = createSanta(1);
    const o = base.obstacles[0];
    const far = run({ ...base, houses: [], x: o.x + o.r + SLED_R + 6, z: o.z - 3 }, 600);
    expect(far.dodgeCount).toBe(0);
    const bumped = run({ ...base, houses: [], x: o.x, z: o.z - 1 }, 600);
    expect(bumped.hitCount).toBe(1);
    expect(bumped.dodgeCount).toBe(0);
  });
});

describe("ゴール", () => {
  it("ゴールの線を越えたら終わり。ツリーの真ん中ならボーナス", () => {
    const base = { ...createSanta(1), obstacles: [], houses: [], targets: [] };
    const center = tick({ ...base, x: 0, z: FINISH_Z - 0.1 }, 16);
    expect(center.phase).toBe("done");
    expect(center.reachedGoal).toBe(true);
    expect(center.treeBonus).toBe(true);
    expect(center.score).toBe(POINTS.tree);
    const edge = tick({ ...base, x: 30, z: FINISH_Z - 0.1 }, 16);
    expect(edge.phase).toBe("done");
    expect(edge.treeBonus).toBe(false);
  });
  it("終わったとき、とどけていない家はとどかなかったになる", () => {
    const s = tick({ ...createSanta(1), obstacles: [], houses: [], x: 0, z: FINISH_Z - 0.1 }, 16);
    expect(s.missed).toBe(TARGET_COUNT);
  });
  it("時間切れでも終わる(ツリーのボーナスはなし)", () => {
    let s: SantaState = { ...createSanta(1), obstacles: [], houses: [] };
    s = { ...s, elapsedMs: MAX_RUN_MS - 8 };
    s = tick(s, 16);
    expect(s.phase).toBe("done");
    expect(s.reachedGoal).toBe(false);
    expect(s.treeBonus).toBe(false);
  });
  it("終わったあとは動かない", () => {
    const done = tick({ ...createSanta(1), obstacles: [], houses: [], x: 0, z: FINISH_Z - 0.1 }, 16);
    expect(tick(done, 16)).toBe(done);
    expect(throwPresent(done)).toBe(done);
    expect(setSteer(done, 1)).toBe(done);
  });
  it("何もしなくても、時間内にかならず終わる", () => {
    for (let seed = 1; seed <= 10; seed += 1) {
      let s = createSanta(seed);
      let guard = 0;
      while (s.phase === "riding" && guard < 20000) {
        s = tick(s, 16);
        guard += 1;
      }
      expect(s.phase).toBe("done");
      expect(s.elapsedMs).toBeLessThanOrEqual(MAX_RUN_MS);
    }
  });
});

describe("点数のはんい", () => {
  it("下限・上限の計算", () => {
    expect(scoreBounds(0, 0, 0, false)).toEqual({ min: 0, max: 0 });
    expect(scoreBounds(2, 1, 3, true).min).toBe(2 * POINTS.perfect + POINTS.good + 3 * POINTS.dodge + POINTS.tree);
    // 届けた数が3で、1本につながり、パーフェクト2個がうしろの倍率に当たる
    const b = scoreBounds(2, 1, 0, false);
    expect(b.max).toBe(Math.round(POINTS.good * 1) + Math.round(POINTS.perfect * 1.1) + Math.round(POINTS.perfect * 1.2));
    expect(b.max).toBeGreaterThanOrEqual(b.min);
  });
  it("maxScore は、全部パーフェクト・よけられるだけ・ツリーの点", () => {
    expect(maxScore()).toBe(scoreBounds(TARGET_COUNT, 0, MAX_OBSTACLES, true).max);
  });
});

describe("お手本の子", () => {
  it("40個の種のどれでも、24軒ぜんぶパーフェクト・ぶつかり0・ツリーのボーナス・約60〜110秒でゴール", () => {
    for (let seed = 1; seed <= 40; seed += 1) {
      const s = playIdeal(seed);
      expect(s.reachedGoal, `seed ${seed}`).toBe(true);
      expect(s.hitCount, `seed ${seed}`).toBe(0);
      expect(s.perfect, `seed ${seed}`).toBe(TARGET_COUNT);
      expect(s.missed, `seed ${seed}`).toBe(0);
      expect(s.treeBonus, `seed ${seed}`).toBe(true);
      expect(s.elapsedMs).toBeGreaterThan(60000);
      expect(s.elapsedMs).toBeLessThan(110000);
    }
  });
  it("点数は、点数のはんいと、最大の点に入る", () => {
    for (let seed = 1; seed <= 10; seed += 1) {
      const s = playIdeal(seed);
      const b = scoreBounds(s.perfect, s.good, s.dodgeCount, s.treeBonus);
      expect(s.score).toBeGreaterThanOrEqual(b.min);
      expect(s.score).toBeLessThanOrEqual(b.max);
      expect(s.score).toBeLessThanOrEqual(maxScore());
    }
  });
  it("最速でも60秒より早くはゴールできない(ずるの下限の根拠)", () => {
    expect(FINISH_Z / SPEED_MAX).toBeGreaterThan(59);
  });
});

describe("道しるべ", () => {
  it("いちばん近い、まだ届けていない家をさす。届けたら次へ", () => {
    const s = createSanta(1);
    expect(guideTarget(s)).toEqual({ x: s.targets[0].x, z: s.targets[0].z, isTree: false });
    const delivered = { ...s, targets: s.targets.map((t, i) => (i === 0 ? { ...t, result: "perfect" as const } : t)) };
    expect(guideTarget(delivered).z).toBe(s.targets[1].z);
  });
  it("追いこした家はささない。家がなくなったらツリー", () => {
    const s = createSanta(1);
    const passed = { ...s, z: s.targets[0].z + 30 };
    expect(guideTarget(passed).z).toBe(s.targets[1].z);
    const none = { ...s, targets: s.targets.map((t) => ({ ...t, result: "missed" as const })) };
    expect(guideTarget(none)).toEqual({ x: 0, z: FINISH_Z, isTree: true });
  });
});
