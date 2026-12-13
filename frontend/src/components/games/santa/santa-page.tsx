"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { AutoFurigana } from "@/components/app/auto-furigana";
import { Button as AppButton } from "@/components/app/button";
import { useSound } from "@/components/app/sound-provider";

import { playsLeftText, quitAction, realButtonState } from "../swim/swim-flow";
import {
  abandonRealSanta,
  fetchSantaSummary,
  finishRealSanta,
  startRealSanta,
  type SantaFinish,
  type SantaStart,
  type SantaSummary,
} from "./santa-api";
import { currentScore, deliveredCount, TARGET_COUNT, type SantaState } from "./santa-engine";
import { SANTA_HINT, SantaGame } from "./santa-game";

type Phase =
  | { kind: "ready" }
  | { kind: "confirm" }
  | { kind: "playing"; mode: "practice"; seed: number }
  | { kind: "playing"; mode: "real"; start: SantaStart }
  | { kind: "saving" }
  | { kind: "result"; mode: "practice"; state: SantaState }
  | { kind: "result"; mode: "real"; state: SantaState; saved: SantaFinish | null; playId: number };

/**
 * スプラのサンタ便(docs/design/2026-12-05-spru-santa-design.md)。
 * 練習: 何回でも・ごほうびなし・サーバーに送らない(ベストはこの画面を開いているあいだだけ)。
 * 本番: 1日2回・ランのタネ・ランキング。始める前に確認の画面を出す
 */
export function SantaPageView() {
  const router = useRouter();
  const { playBgm } = useSound();
  const [phase, setPhase] = useState<Phase>({ kind: "ready" });
  const [summary, setSummary] = useState<SantaSummary | null>(null);
  const [practiceBest, setPracticeBest] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const reload = useCallback(() => void fetchSantaSummary().then(setSummary), []);

  useEffect(() => {
    reload();
  }, [reload]);

  // 曲: はじめの画面 → 遊んでいる間 → 結果の画面。画面を出るときは、次の画面の曲に BgmRouter が切り替える
  useEffect(() => {
    playBgm(phase.kind === "playing" ? "santaPlay" : phase.kind === "result" ? "santaGoal" : "santaStart");
  }, [phase.kind, playBgm]);

  const startPractice = () => {
    setPhase({ kind: "playing", mode: "practice", seed: Math.floor(Math.random() * 2_000_000_000) + 1 });
  };

  const startReal = async () => {
    setError(null);
    setPhase({ kind: "saving" });
    const start = await startRealSanta();
    if (!start) {
      setError("本番を始められませんでした。もう一度ためしてね");
      setPhase({ kind: "ready" });
      reload();
      return;
    }
    setSummary(start);
    setPhase({ kind: "playing", mode: "real", start });
  };

  /** 終えた: 本番(playId あり)はサーバーに送って、ごほうびを決めてもらう。練習は画面の中だけ */
  const finishPlay = async (playId: number | null, state: SantaState) => {
    if (playId === null) {
      setPracticeBest((current) => Math.max(current ?? 0, currentScore(state)));
      setPhase({ kind: "result", mode: "practice", state });
      return;
    }
    setPhase({ kind: "saving" });
    const saved = await finishRealSanta(playId, currentScore(state), deliveredCount(state));
    if (saved) setSummary(saved);
    setPhase({ kind: "result", mode: "real", state, saved, playId });
  };

  /** やめる: 始めたばかりの本番は回を戻す。それ以外の本番は、そこまでの記録で終える */
  const quitPlay = async (playId: number | null, state: SantaState, sinceStartMs: number) => {
    if (playId === null) {
      setPhase({ kind: "ready" });
      return;
    }
    if (quitAction(sinceStartMs) === "abandon") {
      setPhase({ kind: "saving" });
      const after = await abandonRealSanta(playId);
      if (after) {
        setSummary(after);
        setPhase({ kind: "ready" });
        return;
      }
      // 戻せなかった(時計のずれ・電波):その回を、そこまでの記録で終える
    }
    await finishPlay(playId, state);
  };

  if (phase.kind === "playing") {
    return phase.mode === "real" ? (
      <SantaGame
        key={phase.start.play_id}
        mode="real"
        seed={phase.start.seed}
        onFinish={(state) => void finishPlay(phase.start.play_id, state)}
        onQuit={(state, since) => void quitPlay(phase.start.play_id, state, since)}
      />
    ) : (
      <SantaGame
        key={phase.seed}
        mode="practice"
        seed={phase.seed}
        onFinish={(state) => void finishPlay(null, state)}
        onQuit={(state, since) => void quitPlay(null, state, since)}
      />
    );
  }

  const result = phase.kind === "result" ? phase : null;
  const score = result ? currentScore(result.state) : null;
  const real = realButtonState(summary ? summary.real_plays_left : null);
  const saved = result?.mode === "real" ? result.saved : null;

  return (
    <main className="flex min-h-dvh justify-center bg-gradient-to-b from-[#3a2f8a] to-[#b33a55] px-4 py-6 text-[#3b3226]">
      <div className="flex w-full max-w-md flex-col items-center gap-4">
        {summary?.limited && summary.days_left !== null ? (
          <p className="rounded-full bg-[#ffef9e] px-3 py-1 text-xs font-black text-[#7a5a12]">
            <AutoFurigana text={`クリスマス期間限定　あと${summary.days_left}日`} />
          </p>
        ) : (
          <p className="rounded-full bg-[#ffef9e] px-3 py-1 text-xs font-black text-[#7a5a12]">クリスマス</p>
        )}
        <h1 className="text-3xl font-black text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.3)]">スプラのサンタ便</h1>

        {summary && (
          <p className="rounded-full bg-white/90 px-4 py-1 text-sm font-black text-[#7a5a12]">
            <AutoFurigana text={`ランのタネ ${summary.seeds}個`} />
          </p>
        )}

        {result && score !== null ? (
          <div className="w-full rounded-3xl bg-[#fffaf0] p-5 text-center shadow-[0_6px_16px_rgba(0,0,0,0.15)]">
            <p className="text-sm font-bold">
              <AutoFurigana text={result.mode === "real" ? "本番の記録" : "練習の記録"} />
            </p>
            <p className="mt-1 text-5xl font-black">{saved ? saved.score : score}点</p>
            <div className="mt-3 grid grid-cols-2 gap-2 text-base font-black">
              <p className="rounded-2xl bg-white px-3 py-2">
                <AutoFurigana text="とどけた" /> {deliveredCount(result.state)}/{TARGET_COUNT}
              </p>
              <p className="rounded-2xl bg-white px-3 py-2">パーフェクト {result.state.perfect}</p>
              <p className="rounded-2xl bg-white px-3 py-2">
                <AutoFurigana text="いちばんの れんぞく" /> {result.state.bestCombo}
              </p>
              <p className="rounded-2xl bg-white px-3 py-2">ナイスよけ {result.state.dodgeCount}</p>
            </div>
            {result.mode === "real" ? (
              saved ? (
                <div className="mt-3 text-sm font-bold">
                  <p className="text-base font-black text-[#7a5a12]">
                    <AutoFurigana text={`ランのタネ +${saved.seeds_earned}個`} />
                  </p>
                  {saved.bonus > 0 && (
                    <p>
                      <AutoFurigana text={`（きょうの1回目ボーナス +${saved.bonus}個ふくむ）`} />
                    </p>
                  )}
                  {saved.rank !== null && (
                    <p className="mt-1">
                      <AutoFurigana text={`家族のランキング ${saved.rank}位`} />
                    </p>
                  )}
                </div>
              ) : (
                <div className="mt-3">
                  <p className="text-sm font-bold text-[#a33]">記録を送れませんでした。電波のよいところで、もう一度ためしてね</p>
                  <AppButton variant="primary" className="mt-2" onClick={() => void finishPlay(result.playId, result.state)}>
                    もう一度おくる
                  </AppButton>
                </div>
              )
            ) : (
              <p className="mt-3 text-sm font-bold">
                {practiceBest !== null && score >= practiceBest ? "この画面でのベスト！" : `この画面でのベスト ${practiceBest ?? score}点`}
              </p>
            )}
          </div>
        ) : (
          <div className="w-full rounded-3xl bg-[#fffaf0] p-5 text-center text-base font-bold shadow-[0_6px_16px_rgba(0,0,0,0.15)]">
            <p>
              <AutoFurigana text={SANTA_HINT} />
            </p>
            {summary && (
              <p className="mt-2 text-sm text-[#7a5a12]">
                <AutoFurigana text={playsLeftText(summary.real_plays_left)} />
                {summary.best_score !== null && <> ／ ベスト {summary.best_score}点</>}
              </p>
            )}
          </div>
        )}

        {error && <p className="text-sm font-bold text-[#ffd6d6]">{error}</p>}

        <div className="flex w-full flex-col gap-3">
          <AppButton variant="primary" className="h-14 text-lg" disabled={!real.enabled || phase.kind === "saving"} onClick={() => setPhase({ kind: "confirm" })}>
            {real.label}
          </AppButton>
          <AppButton variant="default" className="h-14" disabled={phase.kind === "saving"} onClick={startPractice}>
            <span className="flex flex-col leading-tight">
              <span>試してみる（練習）</span>
              <span className="text-xs font-bold opacity-80">何回でも ／ ごほうびは出ないよ</span>
            </span>
          </AppButton>
          <Link href="/games/spru-santa/ranking" className="contents">
            <AppButton variant="default" className="h-12">
              ランキング
            </AppButton>
          </Link>
          <Link href="/games/spru-run/shop" className="contents">
            <AppButton variant="default" className="h-12">
              タネ交換所
            </AppButton>
          </Link>
          <AppButton variant="default" className="h-12" onClick={() => router.push("/")}>
            もどる
          </AppButton>
        </div>
      </div>

      {phase.kind === "confirm" && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(10,12,30,0.5)] px-6">
          <div role="dialog" aria-modal="true" aria-labelledby="santa-real-title" className="flex w-full max-w-[320px] flex-col items-center gap-4 rounded-3xl bg-[#fffaf0] p-6 text-center">
            <p id="santa-real-title" className="text-base font-black">
              <AutoFurigana text={`本番にちょうせん（のこり${summary?.real_plays_left ?? 0}回）`} />
            </p>
            <p className="text-sm font-bold">
              <AutoFurigana text="本番は、ランキングとランのタネに入るよ。はじめる？" />
            </p>
            <div className="grid w-full grid-cols-2 gap-3">
              <AppButton variant="default" onClick={() => setPhase({ kind: "ready" })}>
                やめる
              </AppButton>
              <AppButton variant="primary" onClick={startReal}>
                はじめる
              </AppButton>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
