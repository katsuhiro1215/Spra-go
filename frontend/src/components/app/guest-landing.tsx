"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";

import { LegalLinks } from "@/components/legal/legal-links";

import { APP_VERSION } from "@/lib/app-version";
import { AssetImage } from "@/components/app/asset-image";
import { AutoFurigana } from "@/components/app/auto-furigana";
import { LogoMark } from "@/components/app/logo-mark";
import { SkyPage } from "@/components/app/sky-page";
import { SPRU_ICONS, STAMP_IMAGES, type StampKey } from "@/components/spru/spru-assets";
import { seasonGreeting } from "@/components/world/season-greeting";

const SAMPLE_COUNTRIES: { code: StampKey; name: string }[] = [
  { code: "jp", name: "日本" },
  { code: "us", name: "アメリカ" },
  { code: "gb", name: "イギリス" },
  { code: "fr", name: "フランス" },
];

/**
 * 未ログインのトップ(docs/design/2026-09-28-top-profiles-design.md 3章)。
 * 各アプリのトップ画面の統一レイアウト(company/spra/CLAUDE.md 2026-11-14): 左上ロゴ・右上バージョン・
 * 中央にアプリ名と入口ボタン・下部に規約リンク。背景はOwner用意の壁紙(旅立つスプラ)
 */
export function GuestLanding() {
  // クリスマスの期間(seasonGreeting と同じ 12/1〜12/25。端末の日付)だけ、夜空の壁紙にする
  const [christmas] = useState(() => seasonGreeting(new Date())?.costume === "christmas");

  return (
    <SkyPage className="items-center">
      {/* スマホの縦長比率で作った壁紙なので、PCなど横長の画面では幅480pxのカードに収め、
          両脇は(写真を引き伸ばさず)SkyPageの空色グラデーションのまま見せる */}
      <div
        className="relative flex w-full max-w-[480px] flex-1 flex-col items-center overflow-hidden px-5 pt-5 pb-8 bg-cover bg-top bg-no-repeat"
        style={{ backgroundImage: `url(/landing/${christmas ? "guest-bg-christmas" : "guest-bg"}.webp)` }}
      >
        <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 z-0 h-36 bg-gradient-to-b from-black/35 to-transparent" />
        <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 z-0 h-64 bg-gradient-to-t from-black/50 to-transparent" />

        <div className="relative z-10 flex w-full items-start justify-between">
          <LogoMark size={40} />
          <span className="rounded-full bg-black/30 px-2.5 py-1 text-xs font-bold text-white/90">{APP_VERSION}</span>
        </div>

        {/* タイトル: 大きく・弾けるポップイン(animate-stage-intro は既存のステージ登場演出を流用)。
            2色づかいで「ポップで明るく」を狙う。本物のロゴ画像ができたら、この見出しを画像に差し替える */}
        <div className="relative z-10 mt-3 flex flex-col items-center text-center">
          <h1 className="animate-stage-intro flex items-baseline gap-1.5 text-[52px] leading-none font-black tracking-tight">
            <span className="text-white [-webkit-text-stroke:3px_#2b6a1b]" style={{ textShadow: "0 4px 0 #1f4a12, 0 10px 18px rgba(0,0,0,0.35)" }}>
              Spra
            </span>
            <span className="-rotate-3 text-[#ffd23f] [-webkit-text-stroke:3px_#b3471a]" style={{ textShadow: "0 4px 0 #8a3313, 0 10px 18px rgba(0,0,0,0.35)" }}>
              Go
            </span>
          </h1>
          <p className="animate-stage-intro-subtitle mt-1 text-sm font-bold text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.45)]">
            <AutoFurigana text="学ぶほど、世界が広がる。" />
          </p>
        </div>

        {/* 国旗と胸の間あたりに、入口ボタンを置く(上の空いた余白はキャラクターと絵をそのまま見せる) */}
        <div aria-hidden className="grow-[6]" />
        <div className="relative z-10 flex w-full max-w-[340px] flex-col items-center">
          <Link
            href="/register"
            className="flex h-[54px] w-full items-center justify-center rounded-2xl border-b-4 border-[#285a19] bg-[#3b7f26] text-lg font-black text-white shadow-lg hover:bg-[#438b2d] focus-visible:ring-4 focus-visible:ring-[#9fd8ff] focus-visible:outline-none active:translate-y-0.5 active:border-b-0"
          >
            はじめる
          </Link>
          <Link
            href="/login"
            className="mt-3 flex items-center gap-1.5 rounded-full bg-[#fffaf0] py-1 pr-4 pl-1.5 text-sm font-black text-[#2b6fa3] shadow-[0_2px_6px_rgba(59,50,38,0.15)] hover:bg-white"
          >
            <AssetImage asset={SPRU_ICONS.login} size={28} />
            <AutoFurigana text="アカウントをお持ちの方はログイン" />
          </Link>
        </div>
        <div aria-hidden className="grow" />

        <div className="relative z-10 flex w-full max-w-[340px] flex-col items-center">
          <p className="text-xs font-bold text-white/85 drop-shadow-[0_1px_3px_rgba(0,0,0,0.4)]">
            <AutoFurigana text="登録なしでお試しクイズ" />
          </p>
          <ul className="mt-2 flex justify-center gap-3">
            {SAMPLE_COUNTRIES.map(({ code, name }) => (
              <li key={code}>
                <Link
                  href={`/world/${code}`}
                  aria-label={`${name}のお試しクイズ`}
                  className="flex flex-col items-center gap-0.5 rounded-xl focus-visible:ring-4 focus-visible:ring-[#9fd8ff] focus-visible:outline-none"
                >
                  <Image
                    src={STAMP_IMAGES[code].src}
                    alt=""
                    width={60}
                    height={60}
                    className="h-[60px] w-[60px] -rotate-6 object-contain transition-transform hover:rotate-0"
                  />
                  <span className="text-[11px] font-bold text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.4)]">{name}</span>
                </Link>
              </li>
            ))}
          </ul>
          <LegalLinks className="mt-6 text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.4)]" />
        </div>
      </div>
    </SkyPage>
  );
}
