"use client";

import { useEffect, useRef, useState } from "react";

import { AutoFurigana } from "@/components/app/auto-furigana";
import { Button as AppButton } from "@/components/app/button";
import { useSound } from "@/components/app/sound-provider";
import { prefersReducedMotion } from "@/lib/motion";

import { createSanta, currentScore, deliveredCount, FINISH_Z, GOOD_R, guideTarget, setSteer, TARGET_COUNT, throwPresent, tick, type SantaState } from "./santa-engine";
import { quitMessage } from "../swim/swim-flow";
import type { SantaScene } from "./santa-scene";

const COUNTDOWN_FROM = 3;
const COUNTDOWN_STEP_MS = 700;
const FINISH_DELAY_MS = 1600;
export const SANTA_HINT = "◀ ▶ をおしている間、ソリがまがるよ。光る家の金色の輪の中で「なげる」をおしてプレゼントをとどけよう！ ゴールは大きなツリー！";

type Popup = { key: number; text: string; tone: "perfect" | "good" | "miss" | "bump" | "dodge" };

/** サンタ便のゲーム画面(docs/design/2026-12-05-spru-santa-design.md)。3Dの場面は、この画面を開いたときに読み込む */
export function SantaGame({
  seed,
  mode,
  onFinish,
  onQuit,
}: {
  seed: number;
  mode: "practice" | "real";
  onFinish: (state: SantaState) => void;
  onQuit: (state: SantaState, sinceStartMs: number) => void;
}) {
  const { play: playSound } = useSound();
  const containerRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<SantaScene | null>(null);
  const [initial] = useState(() => createSanta(seed));
  const stateRef = useRef<SantaState>(initial);
  const [state, setState] = useState<SantaState>(initial);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [countdown, setCountdown] = useState(COUNTDOWN_FROM);
  const [confirmQuit, setConfirmQuit] = useState(false);
  const [popup, setPopup] = useState<Popup | null>(null);
  const pausedRef = useRef(true);
  const finishedRef = useRef(false);
  const startedAt = useRef(0);
  const [quitSince, setQuitSince] = useState(0);
  const popupKey = useRef(0);
  const popupTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showPopup = (text: string, tone: Popup["tone"]) => {
    popupKey.current += 1;
    setPopup({ key: popupKey.current, text, tone });
    if (popupTimer.current) clearTimeout(popupTimer.current);
    popupTimer.current = setTimeout(() => setPopup(null), 900);
  };

  // 3Dの場面を作る(この画面を開いたときだけ three を読み込む)
  useEffect(() => {
    let cancelled = false;
    let created: SantaScene | null = null;
    const container = containerRef.current;
    if (!container) return;
    void import("./santa-scene")
      .then((mod) => {
        if (cancelled) return;
        const lite = window.innerWidth < 480 || (navigator.hardwareConcurrency ?? 8) <= 4;
        created = mod.createSantaScene(container, stateRef.current, { calm: prefersReducedMotion(), lite });
        sceneRef.current = created;
        setReady(true);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    const observer = new ResizeObserver(() => sceneRef.current?.resize());
    observer.observe(container);
    return () => {
      cancelled = true;
      observer.disconnect();
      created?.dispose();
      sceneRef.current = null;
    };
  }, []);

  useEffect(() => {
    pausedRef.current = !ready || countdown > 0 || confirmQuit;
  }, [ready, countdown, confirmQuit]);

  useEffect(() => {
    if (!ready || countdown <= 0) return;
    const timer = setTimeout(() => setCountdown((c) => c - 1), COUNTDOWN_STEP_MS);
    return () => clearTimeout(timer);
  }, [ready, countdown]);

  // サーバーの時計は「本番を始めた」ときから動くので、読み込み・カウントダウンも含めて、この画面を開いた時点から数える
  useEffect(() => {
    startedAt.current = Date.now();
  }, []);

  // 毎コマ
  useEffect(() => {
    let frame = 0;
    let last: number | null = null;
    const loop = (now: number) => {
      const dt = last === null ? 16 : now - last;
      last = now;
      if (!pausedRef.current) {
        const prev = stateRef.current;
        const next = tick(prev, dt);
        stateRef.current = next;
        setState(next);
        if (next.hitCount > prev.hitCount) {
          playSound("swimBump");
          showPopup("おっとっと！", "bump");
        }
        if (next.dodgeCount > prev.dodgeCount) showPopup("ナイスよけ！", "dodge");
        if (next.missed > prev.missed && next.phase === "riding") showPopup("とどかなかった…", "miss");
      }
      sceneRef.current?.update(stateRef.current, now, dt);
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    const resetClock = () => {
      last = null;
    };
    document.addEventListener("visibilitychange", resetClock);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("visibilitychange", resetClock);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const doThrow = () => {
    if (pausedRef.current) return;
    const prev = stateRef.current;
    const next = throwPresent(prev);
    if (next === prev) return;
    stateRef.current = next;
    setState(next);
    const result = next.lastThrow?.result;
    if (result === "perfect") {
      playSound("coin");
      showPopup(next.combo >= 2 ? `パーフェクト！ ${next.combo}れんぞく` : "パーフェクト！", "perfect");
    } else if (result === "good") {
      playSound("correct");
      showPopup("グッド！", "good");
    } else {
      showPopup("もうすこし！", "miss");
    }
  };
  // 曲がる: ◀ ▶ を押している間(キーも同じ)。両方押したら、まっすぐ
  const held = useRef({ left: false, right: false });
  const applySteer = () => {
    const dir = (held.current.right ? 1 : 0) - (held.current.left ? 1 : 0);
    stateRef.current = setSteer(stateRef.current, dir as -1 | 0 | 1);
  };
  const press = (side: "left" | "right", down: boolean) => {
    held.current[side] = down;
    applySteer();
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const down = event.type === "keydown";
      if (event.key === "ArrowLeft" || event.key === "a") press("left", down);
      else if (event.key === "ArrowRight" || event.key === "d") press("right", down);
      else if (down && !event.repeat && (event.key === " " || event.key === "Enter")) {
        event.preventDefault();
        doThrow();
      }
    };
    const release = () => {
      held.current = { left: false, right: false };
      applySteer();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onKey);
    window.addEventListener("blur", release);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onKey);
      window.removeEventListener("blur", release);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ゴール
  useEffect(() => {
    if (state.phase !== "done" || finishedRef.current) return;
    finishedRef.current = true;
    playSound("swimBigClear");
    const timer = setTimeout(() => onFinish(stateRef.current), FINISH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [state.phase, onFinish, playSound]);

  const progress = Math.min(1, state.z / FINISH_Z);
  // 道しるべ: つぎの行き先(とどけ先、なければツリー)が、いまの向きから見てどちらかを、矢印でしめす
  const guide = guideTarget(state);
  const guideDist = Math.hypot(guide.x - state.x, guide.z - state.z);
  const guideDeg = ((Math.atan2(guide.x - state.x, guide.z - state.z) - state.heading) * 180) / Math.PI;
  const inRange = !guide.isTree && guideDist <= GOOD_R;

  return (
    <div className="fixed inset-0 z-40 flex touch-none justify-center bg-[#2b2466] select-none">
      <div className="relative h-full w-full max-w-md overflow-hidden">
        <div ref={containerRef} className="absolute inset-0" />

        {/* 上の表示 */}
        <div className="pointer-events-none absolute inset-x-0 top-0 px-3 pt-3 text-white">
          <div className="flex items-center justify-between gap-2">
            <div className="pointer-events-auto">
              <AppButton
                variant="default"
                size="sm"
                onClick={() => {
                  setQuitSince(Date.now() - startedAt.current);
                  setConfirmQuit(true);
                }}
              >
                やめる
              </AppButton>
            </div>
            <span className="rounded-full bg-white/90 px-3 py-1 text-sm font-black text-[#7a2a2a]">
              とどけた {state.perfect + state.good}/{TARGET_COUNT}
            </span>
            <span className="rounded-full bg-white/90 px-3 py-1 text-sm font-black text-[#7a5a12]">{currentScore(state)}点</span>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/30">
            <div className="h-full rounded-full bg-[#ffd45a]" style={{ width: `${progress * 100}%` }} />
          </div>
          {mode === "practice" && (
            <p className="mt-1 text-center">
              <span className="rounded-full bg-white/90 px-3 py-0.5 text-xs font-black text-[#7a2a2a]">練習(記録は残らないよ)</span>
            </p>
          )}
          {state.phase === "riding" && (
            <div className="mt-2 flex justify-center">
              <span
                className={`flex h-12 min-w-12 items-center justify-center rounded-full px-3 text-lg font-black shadow-md ${
                  inRange ? "animate-pop-in bg-[#ffd45a] text-[#7a2a2a]" : "bg-white/85 text-[#7a5a12]"
                }`}
                aria-hidden="true"
              >
                {inRange ? (
                  "いま！"
                ) : (
                  <span className="inline-block text-3xl leading-none text-[#e0453f]" style={{ transform: `rotate(${guideDeg}deg)` }}>
                    ▲
                  </span>
                )}
              </span>
            </div>
          )}
          {state.combo >= 2 && (
            <p className="mt-2 text-center text-2xl font-black text-[#ffe07a] drop-shadow-[0_2px_3px_rgba(0,0,0,0.5)]">{state.combo} れんぞく！</p>
          )}
        </div>

        {popup && (
          <p
            key={popup.key}
            className={`pointer-events-none absolute inset-x-0 top-[34%] animate-pop-in text-center text-4xl font-black drop-shadow-[0_3px_6px_rgba(0,0,0,0.55)] ${
              popup.tone === "perfect" ? "text-[#ffe07a]" : popup.tone === "good" ? "text-[#bff0ff]" : popup.tone === "dodge" ? "text-[#b6ffb0]" : "text-white"
            }`}
          >
            <AutoFurigana text={popup.text} />
          </p>
        )}

        {/* 曲がるボタン(左)となげるボタン(右) */}
        <div className="absolute inset-x-0 bottom-6 flex items-end justify-between gap-3 px-4">
          <div className="flex gap-3">
            {(["left", "right"] as const).map((side) => (
              <button
                key={side}
                type="button"
                aria-label={side === "left" ? "ひだりへまがる" : "みぎへまがる"}
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  press(side, true);
                }}
                onPointerUp={() => press(side, false)}
                onPointerCancel={() => press(side, false)}
                onContextMenu={(e) => e.preventDefault()}
                className="flex h-20 w-20 items-center justify-center rounded-full bg-white/85 text-4xl font-black text-[#2b2466] shadow-[0_6px_0_#9a93d0,0_10px_18px_rgba(0,0,0,0.35)] active:translate-y-1 active:shadow-[0_2px_0_#9a93d0]"
              >
                {side === "left" ? "◀" : "▶"}
              </button>
            ))}
          </div>
          <button
            type="button"
            onPointerDown={doThrow}
            className="h-20 flex-1 max-w-[200px] rounded-full bg-[#e0453f] text-3xl font-black text-white shadow-[0_6px_0_#8f2a27,0_10px_18px_rgba(0,0,0,0.4)] active:translate-y-1 active:shadow-[0_2px_0_#8f2a27]"
          >
            なげる
          </button>
        </div>

        {!ready && !failed && (
          <div className="absolute inset-0 flex items-center justify-center bg-[#2b2466] text-lg font-black text-white">
            <AutoFurigana text="じゅんびしているよ…" />
          </div>
        )}
        {failed && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-[#2b2466] px-6 text-center text-white">
            <p className="text-lg font-black">
              <AutoFurigana text="この端末では、3Dが動かなかったよ" />
            </p>
            <AppButton variant="default" onClick={() => onQuit(stateRef.current, Date.now() - startedAt.current)}>
              もどる
            </AppButton>
          </div>
        )}

        {ready && countdown > 0 && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center bg-black/25">
            <p key={countdown} className="animate-pop-in text-8xl font-black text-white drop-shadow-[0_4px_8px_rgba(0,0,0,0.5)]">
              {countdown}
            </p>
            <p className="mx-6 mt-3 rounded-2xl bg-white/90 px-4 py-2 text-center text-base font-black text-[#7a2a2a]">
              <AutoFurigana text={SANTA_HINT} />
            </p>
          </div>
        )}

        {state.phase === "done" && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center bg-[rgba(40,20,80,0.4)]">
            <p className="animate-pop-in text-5xl font-black text-[#ffe07a] drop-shadow-[0_4px_8px_rgba(0,0,0,0.5)]">
              <AutoFurigana text="ゴール！" />
            </p>
            <p className="mt-2 text-lg font-black text-white">
              <AutoFurigana text={state.treeBonus ? "ツリーにとうちゃく！ボーナス！" : "ツリーのまん中をめざすとボーナス！"} />
            </p>
            <p className="mt-1 text-base font-black text-white">
              <AutoFurigana text={`${deliveredCount(state)}けんに とどけたよ`} />
            </p>
          </div>
        )}
      </div>

      {confirmQuit && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(10,12,30,0.5)] px-6" onPointerDown={(e) => e.stopPropagation()}>
          <div role="dialog" aria-modal="true" aria-labelledby="santa-quit-title" className="flex w-full max-w-[320px] flex-col items-center gap-4 rounded-3xl bg-[#fffaf0] p-6 text-center text-[#3b3226]">
            <p id="santa-quit-title" className="text-base font-black">
              <AutoFurigana text={quitMessage(mode, quitSince)} />
            </p>
            <div className="grid w-full grid-cols-2 gap-3">
              <AppButton variant="default" onClick={() => onQuit(stateRef.current, quitSince)}>
                やめる
              </AppButton>
              <AppButton variant="primary" onClick={() => setConfirmQuit(false)}>
                つづける
              </AppButton>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
