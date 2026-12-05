/**
 * スプラのサンタ便のゲームの動き(docs/design/2026-12-05-spru-santa-design.md 2・6章)。
 * 3D のことは何も知らない純粋な関数だけ。z は道の上の位置(進むほど大きい)、lane は -1(左)・0・1(右)。
 * 時間を進めるのは tick だけ。画面(santa-scene.ts)はこの状態を描くだけにする。
 * ゲームオーバーはない: ぶつかっても少し遅くなってコンボが切れるだけで、道の終わり(END_Z)に着いたら終わる
 */
export type Lane = -1 | 0 | 1;
export type Side = -1 | 1;
export type TargetResult = null | "perfect" | "good" | "missed";
/** とどけ先の家。side は道の左(-1)か右(1)。z は家の真横の位置 */
export type Target = { z: number; side: Side; result: TargetResult };
export type ObstacleKind = "snowman" | "drift" | "reindeer";
/** じゃまもの。row は同じ段(同じ z)の番号 */
export type Obstacle = { z: number; lane: Lane; kind: ObstacleKind; row: number; hit: boolean; passed: boolean };
/** なげた記録。id が増えたら、画面はプレゼントを飛ばす。targetIndex が null なら、とどけ先のないところへ投げた */
export type ThrowEvent = { id: number; z: number; side: Side; targetIndex: number | null; result: "perfect" | "good" | "miss" };
export type SantaPhase = "riding" | "done";

export type SantaState = {
  seed: number;
  phase: SantaPhase;
  elapsedMs: number;
  z: number;
  lane: Lane;
  /** 直前にいたレーンと、そこを離れたときの z(「ナイスよけ」の判定用) */
  laneFrom: Lane;
  laneFromZ: number;
  combo: number;
  bestCombo: number;
  perfect: number;
  good: number;
  missed: number;
  hitCount: number;
  dodgeCount: number;
  score: number;
  /** ゆっくりになる残り時間 */
  slowMs: number;
  invincibleMs: number;
  throwCooldownMs: number;
  throwCount: number;
  lastThrow: ThrowEvent | null;
  /** 「ナイスよけ」が起きた回数のうち最後の分(画面が文字を出す合図) */
  lastDodgeAtMs: number;
  targets: Target[];
  obstacles: Obstacle[];
};

export const TARGET_COUNT = 24;
export const FIRST_TARGET_Z = 80;
export const TARGET_GAP = 58;
/** 最後の家から、ゴールのツリーまで */
export const FINISH_RUN = 100;
export const END_Z = FIRST_TARGET_Z + (TARGET_COUNT - 1) * TARGET_GAP + FINISH_RUN;

export const SPEED_START = 14;
export const SPEED_MAX = 20;
export const SPEED_GAIN_PER_SEC = 0.07;
export const SLOW_FACTOR = 0.55;
export const SLOW_MS = 1500;
export const INVINCIBLE_MS = 1500;

/** とどけ先の家の真横から、この距離(道の上)以内なら「パーフェクト」「グッド」 */
export const PERFECT_W = 3;
export const GOOD_W = 7;
export const THROW_COOLDOWN_MS = 350;
/** じゃまものに当たる、前後の幅 */
export const HIT_DEPTH = 1.1;
/** 「ナイスよけ」: レーンを変えてから、この距離以内にじゃまものの段を通ったとき */
export const DODGE_W = 16;

export const POINTS = { perfect: 100, good: 50, dodge: 10 } as const;
export const MULT_STEP = 0.1;
export const MULT_MAX = 2;
/** 1回に進める時間の上限(タブを離れたあとなどに一気に進まないように) */
export const MAX_STEP_MS = 100;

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

const KINDS: ObstacleKind[] = ["snowman", "drift", "reindeer"];

/** 種から道を作る。とどけ先の間に、じゃまものの段を1つずつ(最後の家のあとに2つ)。段は、かならず1レーンはあく */
export function buildCourse(seed: number): { targets: Target[]; obstacles: Obstacle[] } {
  const rand = mulberry32(seed);
  const targets: Target[] = [];
  for (let i = 0; i < TARGET_COUNT; i += 1) {
    let side: Side = rand() < 0.5 ? -1 : 1;
    const a = targets[i - 1]?.side;
    const b = targets[i - 2]?.side;
    if (a !== undefined && a === b && side === a) side = (side * -1) as Side;
    targets.push({ z: FIRST_TARGET_Z + i * TARGET_GAP, side, result: null });
  }
  const rowZs: number[] = [];
  for (let i = 0; i < TARGET_COUNT; i += 1) rowZs.push(targets[i].z - TARGET_GAP / 2 + (rand() - 0.5) * 12);
  const last = targets[TARGET_COUNT - 1].z;
  rowZs.push(last + 35, last + 65);
  const obstacles: Obstacle[] = [];
  rowZs.forEach((z, row) => {
    const progress = Math.min(1, row / TARGET_COUNT);
    const two = rand() < 0.15 + 0.35 * progress;
    const free = Math.floor(rand() * 3) - 1;
    const lanes = ([-1, 0, 1] as Lane[]).filter((l) => l !== free);
    const blocked = two ? lanes : [lanes[Math.floor(rand() * lanes.length)]];
    for (const lane of blocked) obstacles.push({ z, lane, kind: KINDS[Math.floor(rand() * KINDS.length)], row, hit: false, passed: false });
  });
  return { targets, obstacles };
}

export function createSanta(seed: number): SantaState {
  const course = buildCourse(seed);
  return {
    seed,
    phase: "riding",
    elapsedMs: 0,
    z: 0,
    lane: 0,
    laneFrom: 0,
    laneFromZ: -1000,
    combo: 0,
    bestCombo: 0,
    perfect: 0,
    good: 0,
    missed: 0,
    hitCount: 0,
    dodgeCount: 0,
    score: 0,
    slowMs: 0,
    invincibleMs: 0,
    throwCooldownMs: 0,
    throwCount: 0,
    lastThrow: null,
    lastDodgeAtMs: -1,
    targets: course.targets,
    obstacles: course.obstacles,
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

/** 全部パーフェクト・全部よけた(段ごと)ときの点数。ずるの確認用(サーバーの上限と同じ値にする) */
export function maxScore(): number {
  let total = 0;
  for (let combo = 1; combo <= TARGET_COUNT; combo += 1) total += Math.round(POINTS.perfect * comboMultiplier(combo));
  return total + (TARGET_COUNT + 2) * POINTS.dodge;
}

export function moveLane(s: SantaState, dir: -1 | 1): SantaState {
  if (s.phase !== "riding") return s;
  const lane = Math.max(-1, Math.min(1, s.lane + dir)) as Lane;
  if (lane === s.lane) return s;
  return { ...s, lane, laneFrom: s.lane, laneFromZ: s.z };
}

/** なげる。近くのとどけ先(まだ結果が出ていないもの)があれば、パーフェクト/グッド。なければ、からぶり(減点はない) */
export function throwPresent(s: SantaState): SantaState {
  if (s.phase !== "riding" || s.throwCooldownMs > 0) return s;
  let index = -1;
  let best = Infinity;
  s.targets.forEach((t, i) => {
    if (t.result !== null) return;
    const d = Math.abs(t.z - s.z);
    if (d <= GOOD_W && d < best) {
      best = d;
      index = i;
    }
  });
  const id = s.throwCount + 1;
  if (index < 0) {
    const next = s.targets.find((t) => t.result === null);
    const event: ThrowEvent = { id, z: s.z, side: next?.side ?? 1, targetIndex: null, result: "miss" };
    return { ...s, throwCount: id, throwCooldownMs: THROW_COOLDOWN_MS, lastThrow: event };
  }
  const result: "perfect" | "good" = best <= PERFECT_W ? "perfect" : "good";
  const combo = s.combo + 1;
  const points = Math.round(POINTS[result] * comboMultiplier(combo));
  const targets = s.targets.map((t, i) => (i === index ? { ...t, result } : t));
  const event: ThrowEvent = { id, z: s.z, side: s.targets[index].side, targetIndex: index, result };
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
  const slow = s.slowMs > 0;
  const speed = baseSpeed(s.elapsedMs) * (slow ? SLOW_FACTOR : 1);
  const prevZ = s.z;
  const z = prevZ + (speed * dt) / 1000;
  let combo = s.combo;
  let hitCount = s.hitCount;
  let dodgeCount = s.dodgeCount;
  let score = s.score;
  let slowMs = Math.max(0, s.slowMs - dt);
  let invincibleMs = Math.max(0, s.invincibleMs - dt);
  let lastDodgeAtMs = s.lastDodgeAtMs;
  const elapsedMs = s.elapsedMs + dt;

  const obstacles = s.obstacles.map((o) => {
    if (o.passed) return o;
    if (o.lane === s.lane && !o.hit && invincibleMs <= 0 && prevZ <= o.z + HIT_DEPTH && z >= o.z - HIT_DEPTH) {
      combo = 0;
      hitCount += 1;
      slowMs = SLOW_MS;
      invincibleMs = INVINCIBLE_MS;
      return { ...o, hit: true };
    }
    if (z > o.z + HIT_DEPTH) {
      if (!o.hit && o.lane === s.laneFrom && o.z - s.laneFromZ >= 0 && o.z - s.laneFromZ <= DODGE_W) {
        dodgeCount += 1;
        score += POINTS.dodge;
        lastDodgeAtMs = elapsedMs;
      }
      return { ...o, passed: true };
    }
    return o;
  });

  let missed = s.missed;
  const targets = s.targets.map((t) => {
    if (t.result === null && z > t.z + GOOD_W) {
      missed += 1;
      combo = 0;
      return { ...t, result: "missed" as const };
    }
    return t;
  });

  return {
    ...s,
    phase: z >= END_Z ? "done" : "riding",
    elapsedMs,
    z: Math.min(z, END_Z),
    combo,
    hitCount,
    dodgeCount,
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
