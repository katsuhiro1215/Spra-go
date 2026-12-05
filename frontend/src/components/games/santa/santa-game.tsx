"use client";

import { useEffect, useRef, useState } from "react";

import { AutoFurigana } from "@/components/app/auto-furigana";
import { Button as AppButton } from "@/components/app/button";
import { useSound } from "@/components/app/sound-provider";
import { prefersReducedMotion } from "@/lib/motion";

import { createSanta, currentScore, moveLane, END_Z, TARGET_COUNT, throwPresent, tick, type SantaState } from "./santa-engine";
import type { SantaScene } from "./santa-scene";

const COUNTDOWN_FROM = 3;
const COUNTDOWN_STEP_MS = 700;
const FINISH_DELAY_MS = 1600;
export const SANTA_HINT = "左右をタップでレーンいどう。光る家の前で「なげる」を押してプレゼントをとどけよう！";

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
  const quitSince = useRef(0);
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

  useEffect(() => {
    if (ready && countdown === 0 && startedAt.current === 0) startedAt.current = Date.now();
  }, [ready, countdown]);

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
        if (next.missed > prev.missed && next.missed > 0) showPopup("とどかなかった…", "miss");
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
  const doMove = (dir: -1 | 1) => {
    if (pausedRef.current) return;
    const prev = stateRef.current;
    const next = moveLane(prev, dir);
    if (next === prev) return;
    stateRef.current = next;
    setState(next);
  };

  const onPlayfieldPointer = (event: React.PointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    doMove(event.clientX - rect.left < rect.width / 2 ? -1 : 1);
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.repeat) return;
      if (event.key === "ArrowLeft" || event.key === "a") doMove(-1);
      else if (event.key === "ArrowRight" || event.key === "d") doMove(1);
      else if (event.key === " " || event.key === "Enter") {
        event.preventDefault();
        doThrow();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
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

  const progress = Math.min(1, state.z / END_Z);
  const resolved = state.targets.filter((t) => t.result !== null).length;

  return (
    <div className="fixed inset-0 z-40 flex touch-none justify-center bg-[#2b2466] select-none">
      <div className="relative h-full w-full max-w-md overflow-hidden" onPointerDown={onPlayfieldPointer}>
        <div ref={containerRef} className="absolute inset-0" />

        {/* 上の表示 */}
        <div className="pointer-events-none absolute inset-x-0 top-0 px-3 pt-3 text-white">
          <div className="flex items-center justify-between gap-2">
            <div className="pointer-events-auto" onPointerDown={(e) => e.stopPropagation()}>
              <AppButton
                variant="default"
                size="sm"
                onClick={() => {
                  quitSince.current = startedAt.current ? Date.now() - startedAt.current : 0;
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
          {state.combo >= 2 && (
            <p className="mt-2 text-center text-2xl font-black text-[#ffe07a] drop-shadow-[0_2px_3px_rgba(0,0,0,0.5)]">{state.combo} れんぞく！</p>
          )}
          {mode === "practice" && (
            <p className="mt-1 text-center">
              <span className="rounded-full bg-white/90 px-3 py-0.5 text-xs font-black text-[#7a2a2a]">練習(記録は残らないよ)</span>
            </p>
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

        {/* なげるボタン */}
        <div className="absolute inset-x-0 bottom-6 flex justify-center px-6" onPointerDown={(e) => e.stopPropagation()}>
          <button
            type="button"
            onPointerDown={doThrow}
            className="h-20 w-full max-w-[260px] rounded-full bg-[#e0453f] text-3xl font-black text-white shadow-[0_6px_0_#8f2a27,0_10px_18px_rgba(0,0,0,0.4)] active:translate-y-1 active:shadow-[0_2px_0_#8f2a27]"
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
            <AppButton variant="default" onClick={() => onQuit(stateRef.current, 0)}>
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
              <AutoFurigana text={`${resolved}けんの家を まわったよ`} />
            </p>
          </div>
        )}
      </div>

      {confirmQuit && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(10,12,30,0.5)] px-6" onPointerDown={(e) => e.stopPropagation()}>
          <div role="dialog" aria-modal="true" aria-labelledby="santa-quit-title" className="flex w-full max-w-[320px] flex-col items-center gap-4 rounded-3xl bg-[#fffaf0] p-6 text-center text-[#3b3226]">
            <p id="santa-quit-title" className="text-base font-black">
              <AutoFurigana text={mode === "practice" ? "やめる？練習だから、記録は残らないよ" : "やめる？ここまでの記録で終わるよ"} />
            </p>
            <div className="grid w-full grid-cols-2 gap-3">
              <AppButton variant="default" onClick={() => onQuit(stateRef.current, quitSince.current)}>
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
