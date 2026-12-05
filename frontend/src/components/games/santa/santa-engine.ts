/**
 * スプラのサンタ便のゲームの動き(docs/design/2026-12-05-spru-santa-design.md 第2版 6章)。
 * 3D のことは何も知らない純粋な関数だけ。地面を上から見た2次元で、x は左右(右が+)、z は坂を下る向き(ツリーの方が+)。
 * 時間を進めるのは tick だけ。画面(santa-scene.ts)はこの状態を描くだけにする。
 * ゲームオーバーはない: ぶつかっても少し遅くなってコンボが切れるだけで、ゴールの線(FINISH_Z)を越えたら終わる
 */
export type TargetResult = null | "perfect" | "good" | "missed";
/** とどけ先の家。x,z は家の中心 */
export type Target = { x: number; z: number; result: TargetResult };
/** ふつうの家(ぶつかるだけ) */
export type House = { x: number; z: number };
export type ObstacleKind = "snowman" | "drift" | "reindeer" | "tree";
/** じゃまもの。minGap は、いちばん近づいたときの円どうしのすき間(ナイスよけの判定用) */
export type Obstacle = { x: number; z: number; kind: ObstacleKind; r: number; hit: boolean; passed: boolean; minGap: number };
export type PathPoint = { x: number; z: number };
/** なげた記録。id が増えたら、画面はプレゼントを飛ばす。targetIndex が null なら、とどけ先のないところへ投げた。rel は、向きに対して、とどけ先が左(-1)か右(1)か */
export type ThrowEvent = {
  id: number;
  fromX: number;
  fromZ: number;
  toX: number;
  toZ: number;
  rel: -1 | 1;
  targetIndex: number | null;
  result: "perfect" | "good" | "miss";
};
export type SantaPhase = "riding" | "done";

export type SantaState = {
  seed: number;
  phase: SantaPhase;
  elapsedMs: number;
  x: number;
  z: number;
  /** 向き(ラジアン)。0 がツリーの方へまっすぐ、+ が右 */
  heading: number;
  /** いま押している曲がる向き(-1・0・1) */
  steer: -1 | 0 | 1;
  combo: number;
  bestCombo: number;
  perfect: number;
  good: number;
  missed: number;
  hitCount: number;
  dodgeCount: number;
  /** ゴールの線を越えたとき、ツリーの近く(真ん中)だった */
  treeBonus: boolean;
  /** ゴールの線を越えた(時間切れで終わったら false) */
  reachedGoal: boolean;
  score: number;
  /** ゆっくりになる残り時間 */
  slowMs: number;
  invincibleMs: number;
  throwCooldownMs: number;
  throwCount: number;
  lastThrow: ThrowEvent | null;
  /** 「ナイスよけ」が起きた時刻(画面が文字を出す合図) */
  lastDodgeAtMs: number;
  targets: Target[];
  houses: House[];
  obstacles: Obstacle[];
  /** お手本の道筋(テスト用。画面には見せない) */
  path: PathPoint[];
};

export const TARGET_COUNT = 24;
export const FIELD_HALF = 55;
export const FIRST_TARGET_Z = 70;
export const TARGET_GAP = 45;
/** 最後の家から、ゴールの線まで */
export const FINISH_RUN = 90;
export const FINISH_Z = FIRST_TARGET_Z + (TARGET_COUNT - 1) * TARGET_GAP + FINISH_RUN;
export const TREE_R = 8;
export const MAX_RUN_MS = 150000;

export const SPEED_START = 17.5;
export const SPEED_MAX = 25;
export const SPEED_GAIN_PER_SEC = 0.0875;
export const SLOW_FACTOR = 0.55;
export const SLOW_MS = 1500;
export const INVINCIBLE_MS = 1500;

export const MAX_HEADING = (60 * Math.PI) / 180;
export const TURN_RATE = (130 * Math.PI) / 180;
export const RECENTER_RATE = (40 * Math.PI) / 180;

export const SLED_R = 0.9;
export const HOUSE_R = 3.2;
/** なげて、家の中心からこの距離以内なら「パーフェクト」「グッド」 */
export const PERFECT_R = 7.5;
export const GOOD_R = 12;
/** とどけ先の家を、これだけ追いこしたら「とどかなかった」 */
export const MISS_BEHIND = 12;
export const THROW_COOLDOWN_MS = 350;
/** 「ナイスよけ」: 円どうしのすき間がこの値以内(でぶつかっていない)でぬけたとき */
export const DODGE_GAP = 1.6;

export const POINTS = { perfect: 100, good: 50, dodge: 10, tree: 200 } as const;
export const MULT_STEP = 0.1;
export const MULT_MAX = 2;
/** 1回に進める時間の上限(タブを離れたあとなどに一気に進まないように) */
export const MAX_STEP_MS = 100;

export const MAX_OBSTACLES = 70;
const HOUSE_COUNT = 30;
const OBSTACLE_COUNT = 60;
/** お手本の道筋が、とどけ先の家の中心から横にはなれる距離(ぶつかる距離 4.1 より大きく、パーフェクト 7.5 より小さい) */
const PASS_OFFSET = 5.8;
/** お手本の道筋で、家の何手前からまっすぐ入るか */
const APPROACH = 12;
/** となりの家へ、横にずれてよい最大の距離(60度までの向きで無理なく曲がれる) */
const MAX_SHIFT = 30;
/** お手本の道筋のまわりに、ものを置かない広さ(自分の大きさにたす) */
const PATH_CLEAR = 5;
const ITEM_GAP = 3;
const OBSTACLE_RADIUS: Record<ObstacleKind, number> = { snowman: 1, drift: 1.4, reindeer: 1.2, tree: 1.1 };
const KINDS: ObstacleKind[] = ["snowman", "drift", "reindeer", "tree"];

/** 種から決まる乱数(mulberry32)。swim-engine.ts と同じ */
function mulberry32(seed: number): () => number {
  let a = (seed * 2654435761) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function distToSegment(px: number, pz: number, a: PathPoint, b: PathPoint): number {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const len2 = dx * dx + dz * dz;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - a.x) * dx + (pz - a.z) * dz) / len2));
  return Math.hypot(px - (a.x + t * dx), pz - (a.z + t * dz));
}

function distToPath(x: number, z: number, path: PathPoint[]): number {
  let best = Infinity;
  for (let i = 1; i < path.length; i += 1) best = Math.min(best, distToSegment(x, z, path[i - 1], path[i]));
  return best;
}

/**
 * 種から坂の町を作る。かならず「全部パーフェクトで、何にもぶつからずにゴールできる道筋(path)」が1本はある。
 * 家・じゃまものは、その道筋のまわり(PATH_CLEAR + 自分の大きさ)には置かない
 */
export function buildCourse(seed: number): { targets: Target[]; houses: House[]; obstacles: Obstacle[]; path: PathPoint[] } {
  const rand = mulberry32(seed);
  const limit = FIELD_HALF - 12;
  const targets: Target[] = [];
  const path: PathPoint[] = [{ x: 0, z: 0 }];
  let px = 0;
  for (let i = 0; i < TARGET_COUNT; i += 1) {
    const z = FIRST_TARGET_Z + i * TARGET_GAP + (rand() - 0.5) * 6;
    px = Math.max(-limit, Math.min(limit, px + (rand() - 0.5) * 2 * MAX_SHIFT));
    const side = rand() < 0.5 ? -1 : 1;
    targets.push({ x: px + side * PASS_OFFSET, z, result: null });
    path.push({ x: px, z: z - APPROACH }, { x: px, z });
  }
  path.push({ x: 0, z: FINISH_Z });

  type Placed = { x: number; z: number; r: number };
  const placed: Placed[] = targets.map((t) => ({ x: t.x, z: t.z, r: HOUSE_R }));
  const tryPlace = (r: number, zMin: number, zMax: number, bias: boolean): Placed | null => {
    for (let attempt = 0; attempt < 40; attempt += 1) {
      const u = rand();
      const z = zMin + (zMax - zMin) * (bias ? Math.sqrt(u) : u);
      const x = (rand() * 2 - 1) * (FIELD_HALF - r - 2);
      if (distToPath(x, z, path) < PATH_CLEAR + r) continue;
      if (placed.some((p) => Math.hypot(p.x - x, p.z - z) < p.r + r + ITEM_GAP)) continue;
      return { x, z, r };
    }
    return null;
  };

  const houses: House[] = [];
  for (let i = 0; i < HOUSE_COUNT; i += 1) {
    const p = tryPlace(HOUSE_R, 30, FINISH_Z - 40, false);
    if (!p) continue;
    placed.push(p);
    houses.push({ x: p.x, z: p.z });
  }
  const obstacles: Obstacle[] = [];
  for (let i = 0; i < OBSTACLE_COUNT; i += 1) {
    const kind = KINDS[Math.floor(rand() * KINDS.length)];
    const p = tryPlace(OBSTACLE_RADIUS[kind], 30, FINISH_Z - 30, true);
    if (!p) continue;
    placed.push(p);
    obstacles.push({ x: p.x, z: p.z, kind, r: p.r, hit: false, passed: false, minGap: Infinity });
  }
  obstacles.sort((a, b) => a.z - b.z);
  return { targets, houses, obstacles, path };
}

export function createSanta(seed: number): SantaState {
  const course = buildCourse(seed);
  return {
    seed,
    phase: "riding",
    elapsedMs: 0,
    x: 0,
    z: 0,
    heading: 0,
    steer: 0,
    combo: 0,
    bestCombo: 0,
    perfect: 0,
    good: 0,
    missed: 0,
    hitCount: 0,
    dodgeCount: 0,
    treeBonus: false,
    reachedGoal: false,
    score: 0,
    slowMs: 0,
    invincibleMs: 0,
    throwCooldownMs: 0,
    throwCount: 0,
    lastThrow: null,
    lastDodgeAtMs: -1,
    targets: course.targets,
    houses: course.houses,
    obstacles: course.obstacles,
    path: course.path,
  };
}

/** 経過時間から決まる、ふつうの速さ(ゆっくりのときは、これに SLOW_FACTOR をかける) */
export function baseSpeed(elapsedMs: number): number {
  return Math.min(SPEED_MAX, SPEED_START + (elapsedMs / 1000) * SPEED_GAIN_PER_SEC);
}

export function comboMultiplier(combo: number): number {
  return Math.min(MULT_MAX, 1 + MULT_STEP * Math.max(0, combo - 1));
}

export function currentScore(s: SantaState): number {
  return s.score;
}

/**
 * パーフェクト・グッド・よけた・ツリーの数から、あり得る点数のはんい。
 * 下限=コンボがずっと1のとき、上限=届けた数がすべて1本のコンボでつながり、パーフェクトが倍率の高い方に当たったとき。
 * サーバーも同じ式で、申告された点数がはんいに入っているかを確かめる(6-5章)
 */
export function scoreBounds(perfect: number, good: number, dodge: number, tree: boolean): { min: number; max: number } {
  const extra = dodge * POINTS.dodge + (tree ? POINTS.tree : 0);
  const k = perfect + good;
  let max = extra;
  for (let i = 1; i <= k; i += 1) {
    const base = i > k - perfect ? POINTS.perfect : POINTS.good;
    max += Math.round(base * comboMultiplier(i));
  }
  return { min: perfect * POINTS.perfect + good * POINTS.good + extra, max };
}

/** 全部パーフェクト・よけられるだけよけて・ツリーのとき(ずるの確認の最大値) */
export function maxScore(): number {
  return scoreBounds(TARGET_COUNT, 0, MAX_OBSTACLES, true).max;
}

/** 曲がる向きをきめる(◀ を押している間 -1、▶ を押している間 1、放したら 0) */
export function setSteer(s: SantaState, dir: -1 | 0 | 1): SantaState {
  if (s.phase !== "riding" || s.steer === dir) return s;
  return { ...s, steer: dir };
}

/** なげる。いちばん近い、まだ結果のないとどけ先をねらう。輪の中ならパーフェクト/グッド、外ならからぶり(減点はない) */
export function throwPresent(s: SantaState): SantaState {
  if (s.phase !== "riding" || s.throwCooldownMs > 0) return s;
  let index = -1;
  let best = Infinity;
  s.targets.forEach((t, i) => {
    if (t.result !== null) return;
    const d = Math.hypot(t.x - s.x, t.z - s.z);
    if (d < best) {
      best = d;
      index = i;
    }
  });
  const id = s.throwCount + 1;
  // ソリの向きから見て、ねらった家が左右どちらか
  const rel = (index >= 0 ? (s.targets[index].x - s.x) * Math.cos(s.heading) - (s.targets[index].z - s.z) * Math.sin(s.heading) : 1) < 0 ? -1 : 1;
  if (index < 0 || best > GOOD_R) {
    const event: ThrowEvent = { id, fromX: s.x, fromZ: s.z, toX: s.x + rel * 7, toZ: s.z + 6, rel, targetIndex: null, result: "miss" };
    return { ...s, throwCount: id, throwCooldownMs: THROW_COOLDOWN_MS, lastThrow: event };
  }
  const result: "perfect" | "good" = best <= PERFECT_R ? "perfect" : "good";
  const combo = s.combo + 1;
  const points = Math.round(POINTS[result] * comboMultiplier(combo));
  const t = s.targets[index];
  const targets = s.targets.map((x, i) => (i === index ? { ...x, result } : x));
  const event: ThrowEvent = { id, fromX: s.x, fromZ: s.z, toX: t.x, toZ: t.z, rel, targetIndex: index, result };
  return {
    ...s,
    targets,
    combo,
    bestCombo: Math.max(s.bestCombo, combo),
    perfect: s.perfect + (result === "perfect" ? 1 : 0),
    good: s.good + (result === "good" ? 1 : 0),
    score: s.score + points,
    throwCount: id,
    throwCooldownMs: THROW_COOLDOWN_MS,
    lastThrow: event,
  };
}

export function tick(s: SantaState, dtMs: number): SantaState {
  if (s.phase !== "riding") return s;
  const dt = Math.min(dtMs, MAX_STEP_MS);
  const dtSec = dt / 1000;
  const elapsedMs = s.elapsedMs + dt;

  // 向き: 押している間は回り、放すとゆっくりまっすぐに戻る
  let heading = s.heading;
  if (s.steer !== 0) {
    heading += s.steer * TURN_RATE * dtSec;
  } else {
    const back = RECENTER_RATE * dtSec;
    heading = Math.abs(heading) <= back ? 0 : heading - Math.sign(heading) * back;
  }
  heading = Math.max(-MAX_HEADING, Math.min(MAX_HEADING, heading));

  const speed = baseSpeed(s.elapsedMs) * (s.slowMs > 0 ? SLOW_FACTOR : 1);
  let x = s.x + speed * Math.sin(heading) * dtSec;
  let z = s.z + speed * Math.cos(heading) * dtSec;
  // 広場のはし: おっとっとにはせず、はしにそってすべる
  const edge = FIELD_HALF - SLED_R;
  x = Math.max(-edge, Math.min(edge, x));

  let combo = s.combo;
  let hitCount = s.hitCount;
  let dodgeCount = s.dodgeCount;
  let score = s.score;
  let slowMs = Math.max(0, s.slowMs - dt);
  let invincibleMs = Math.max(0, s.invincibleMs - dt);
  let lastDodgeAtMs = s.lastDodgeAtMs;

  const bump = () => {
    if (invincibleMs > 0) return;
    combo = 0;
    hitCount += 1;
    slowMs = SLOW_MS;
    invincibleMs = INVINCIBLE_MS;
  };

  // 家: 通りぬけられない。円の外へ押し出して、ぶつかったらおっとっと
  const solid = [...s.targets, ...s.houses];
  for (const h of solid) {
    const dx = x - h.x;
    const dz = z - h.z;
    const d = Math.hypot(dx, dz);
    const min = HOUSE_R + SLED_R;
    if (d < min) {
      const nx = d === 0 ? 0 : dx / d;
      const nz = d === 0 ? -1 : dz / d;
      x = h.x + nx * min;
      z = h.z + nz * min;
      bump();
    }
  }
  x = Math.max(-edge, Math.min(edge, x));

  // じゃまもの: 通りぬけられるが、ぶつかったらおっとっと。うしろへ通り過ぎたとき、すれすれなら「ナイスよけ」
  const obstacles = s.obstacles.map((o) => {
    if (o.passed) return o;
    const gap = Math.hypot(x - o.x, z - o.z) - o.r - SLED_R;
    let hit = o.hit;
    if (gap < 0 && !hit && invincibleMs <= 0) {
      hit = true;
      bump();
    }
    const minGap = Math.min(o.minGap, gap);
    if (z > o.z + 2) {
      if (!hit && minGap >= 0 && minGap <= DODGE_GAP) {
        dodgeCount += 1;
        score += POINTS.dodge;
        lastDodgeAtMs = elapsedMs;
      }
      return { ...o, hit, minGap, passed: true };
    }
    return hit === o.hit && minGap === o.minGap ? o : { ...o, hit, minGap };
  });

  let missed = s.missed;
  let targets = s.targets.map((t) => {
    if (t.result === null && z > t.z + MISS_BEHIND) {
      missed += 1;
      combo = 0;
      return { ...t, result: "missed" as const };
    }
    return t;
  });

  // ゴール: 線を越えたら終わり。ツリーの近くならボーナス。時間切れでも終わる
  const reachedGoal = z >= FINISH_Z;
  const done = reachedGoal || elapsedMs >= MAX_RUN_MS;
  let treeBonus = false;
  if (reachedGoal && Math.abs(x) <= TREE_R) {
    treeBonus = true;
    score += POINTS.tree;
  }
  if (done) {
    targets = targets.map((t) => {
      if (t.result !== null) return t;
      missed += 1;
      return { ...t, result: "missed" as const };
    });
  }

  return {
    ...s,
    phase: done ? "done" : "riding",
    elapsedMs,
    x,
    z: Math.min(z, FINISH_Z),
    heading,
    combo,
    hitCount,
    dodgeCount,
    treeBonus,
    reachedGoal,
    score,
    missed,
    slowMs,
    invincibleMs,
    lastDodgeAtMs,
    throwCooldownMs: Math.max(0, s.throwCooldownMs - dt),
    targets,
    obstacles,
  };
}

/** 結果の画面に出す「とどけた数」 */
export function deliveredCount(s: SantaState): number {
  return s.perfect + s.good;
}

/**
 * 道しるべの行き先: いちばん近い、まだ届けていない(追いこしていない)とどけ先。なければゴールのツリー。
 * 画面が矢印をつくるのに使う
 */
export function guideTarget(s: SantaState): { x: number; z: number; isTree: boolean } {
  let best: { x: number; z: number } | null = null;
  let bestD = Infinity;
  for (const t of s.targets) {
    if (t.result !== null || t.z < s.z - MISS_BEHIND + 2) continue;
    const d = Math.hypot(t.x - s.x, t.z - s.z);
    if (d < bestD) {
      bestD = d;
      best = t;
    }
  }
  return best ? { x: best.x, z: best.z, isTree: false } : { x: 0, z: FINISH_Z, isTree: true };
}
