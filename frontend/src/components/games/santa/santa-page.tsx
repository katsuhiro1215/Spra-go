"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import { AutoFurigana } from "@/components/app/auto-furigana";
import { Button as AppButton } from "@/components/app/button";
import { useSound } from "@/components/app/sound-provider";

import { currentScore, deliveredCount, TARGET_COUNT, type SantaState } from "./santa-engine";
import { SANTA_HINT, SantaGame } from "./santa-game";

type Phase = { kind: "ready" } | { kind: "playing"; seed: number } | { kind: "result"; state: SantaState };

/**
 * スプラのサンタ便(docs/design/2026-12-05-spru-santa-design.md)。いまは段階1: 練習だけ(サーバーなし・ごほうびなし)。
 * 本番(1日2回・ランのタネ・ランキング)は段階2で足す
 */
export function SantaPageView() {
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>({ kind: "ready" });
  const [best, setBest] = useState<number | null>(null);
  const { playBgm } = useSound();

  // 曲: はじめの画面 → 遊んでいる間 → 結果の画面。画面を出るときは、次の画面の曲に BgmRouter が切り替える
  useEffect(() => {
    playBgm(phase.kind === "playing" ? "santaPlay" : phase.kind === "result" ? "santaGoal" : "santaStart");
  }, [phase.kind, playBgm]);

  if (phase.kind === "playing") {
    return (
      <SantaGame
        key={phase.seed}
        mode="practice"
        seed={phase.seed}
        onFinish={(state) => {
          setBest((current) => Math.max(current ?? 0, currentScore(state)));
          setPhase({ kind: "result", state });
        }}
        onQuit={() => setPhase({ kind: "ready" })}
      />
    );
  }

  const result = phase.kind === "result" ? phase.state : null;
  const start = () => setPhase({ kind: "playing", seed: Math.floor(Math.random() * 2_000_000_000) + 1 });

  return (
    <main className="flex min-h-dvh justify-center bg-gradient-to-b from-[#3a2f8a] to-[#b33a55] px-4 py-6 text-[#3b3226]">
      <div className="flex w-full max-w-md flex-col items-center gap-4">
        <p className="rounded-full bg-[#ffef9e] px-3 py-1 text-xs font-black text-[#7a5a12]">クリスマス</p>
        <h1 className="text-3xl font-black text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.3)]">スプラのサンタ便</h1>

        {result ? (
          <div className="w-full rounded-3xl bg-[#fffaf0] p-5 text-center shadow-[0_6px_16px_rgba(0,0,0,0.15)]">
            <p className="text-sm font-bold">
              <AutoFurigana text="練習の記録" />
            </p>
            <p className="mt-1 text-5xl font-black">{currentScore(result)}点</p>
            <div className="mt-3 grid grid-cols-2 gap-2 text-base font-black">
              <p className="rounded-2xl bg-white px-3 py-2">
                <AutoFurigana text="とどけた" /> {deliveredCount(result)}/{TARGET_COUNT}
              </p>
              <p className="rounded-2xl bg-white px-3 py-2">パーフェクト {result.perfect}</p>
              <p className="rounded-2xl bg-white px-3 py-2">
                <AutoFurigana text="いちばんの れんぞく" /> {result.bestCombo}
              </p>
              <p className="rounded-2xl bg-white px-3 py-2">ナイスよけ {result.dodgeCount}</p>
            </div>
            <p className="mt-3 text-sm font-bold">{best !== null && currentScore(result) >= best ? "この画面でのベスト！" : `この画面でのベスト ${best ?? currentScore(result)}点`}</p>
          </div>
        ) : (
          <div className="w-full rounded-3xl bg-[#fffaf0] p-5 text-center text-base font-bold shadow-[0_6px_16px_rgba(0,0,0,0.15)]">
            <p>
              <AutoFurigana text={SANTA_HINT} />
            </p>
            <p className="mt-2 text-sm text-[#7a5a12]">
              <AutoFurigana text="いまは練習だけ。本番は、もうすぐだよ" />
            </p>
          </div>
        )}

        <div className="flex w-full flex-col gap-3">
          <AppButton variant="primary" className="h-14 text-lg" onClick={start}>
            {result ? "もういちど（練習）" : "試してみる（練習）"}
          </AppButton>
          <AppButton variant="default" className="h-12" onClick={() => router.push("/")}>
            もどる
          </AppButton>
        </div>
      </div>
    </main>
  );
}
