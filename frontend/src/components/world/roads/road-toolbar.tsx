import { Check, Droplets, Eraser, Hand, Redo2, Route, Undo2, type LucideIcon } from "lucide-react";

import { AutoFurigana } from "@/components/app/auto-furigana";

import type { RoadTool } from "./road-edit";

export type RoadMode = RoadTool | "move";

/** いま引いているもの。道か、水(docs/design/2026-12-08-town-water-design.md 3-1) */
export type RoadLayer = "road" | "water";

const BUTTON =
  "flex min-w-[52px] flex-col items-center gap-0.5 rounded-xl px-2 py-1.5 text-[11px] font-black text-[#3b3226] focus-visible:outline-3 focus-visible:outline-[#f2b632] disabled:opacity-35";

function ToolButton({
  icon: Icon,
  label,
  active = false,
  disabled = false,
  onClick,
}: {
  icon: LucideIcon;
  label: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={active}
      className={`${BUTTON} ${active ? "bg-[#d9f0c9] text-[#2e6b1c]" : ""}`}
    >
      <Icon className="h-5 w-5" aria-hidden />
      <span>
        <AutoFurigana text={label} />
      </span>
    </button>
  );
}

/** 道をつくる道具(docs/design/2026-10-19-town-roads-design.md 3-1)。画面の下、右下の丸いボタン・下のメニューより上に出す */
export function RoadToolbar({
  layer = "road",
  waterAvailable = false,
  onLayer,
  mode,
  canUndo,
  canRedo,
  onMode,
  onUndo,
  onRedo,
  onDone,
  note = null,
}: {
  /** 引けなかったときなどの短いお知らせ */
  note?: string | null;
  layer?: RoadLayer;
  /** 水の道具が使えるか(Lv3から)。使えないときは、切り替えを出さない */
  waterAvailable?: boolean;
  onLayer?: (layer: RoadLayer) => void;
  mode: RoadMode;
  canUndo: boolean;
  canRedo: boolean;
  onMode: (mode: RoadMode) => void;
  onUndo: () => void;
  onRedo: () => void;
  onDone: () => void;
}) {
  const water = layer === "water";
  return (
    <>
      {note && (
        <p
          role="status"
          className={`fixed right-0 ${waterAvailable && onLayer ? "bottom-[272px]" : "bottom-[214px]"} left-0 z-30 mx-auto w-fit max-w-[calc(100vw-32px)] rounded-full bg-[#fdebe5] px-3 py-1.5 text-[12.5px] font-bold text-[#a33a22] shadow-[0_2px_8px_rgba(59,50,38,0.2)]`}
        >
          <AutoFurigana text={note} />
        </p>
      )}
      {waterAvailable && onLayer && (
        <div
          role="group"
          aria-label="つくるもの"
          className="fixed right-0 bottom-[212px] left-0 z-30 mx-auto flex w-fit gap-1 rounded-full bg-[rgba(255,250,240,0.97)] p-1 shadow-[0_2px_8px_rgba(59,50,38,0.25)]"
        >
          <button
            type="button"
            aria-pressed={!water}
            onClick={() => onLayer("road")}
            className={`flex min-h-[40px] items-center gap-1.5 rounded-full px-5 py-1 text-[14px] font-black focus-visible:outline-3 focus-visible:outline-[#f2b632] ${!water ? "bg-[#d9f0c9] text-[#2e6b1c]" : "text-[#3b3226]"}`}
          >
            <Route className="h-5 w-5" aria-hidden />
            <AutoFurigana text="みち" />
          </button>
          <button
            type="button"
            aria-pressed={water}
            onClick={() => onLayer("water")}
            className={`flex min-h-[40px] items-center gap-1.5 rounded-full px-5 py-1 text-[14px] font-black focus-visible:outline-3 focus-visible:outline-[#f2b632] ${water ? "bg-[#cfe8f7] text-[#1f5a85]" : "text-[#3b3226]"}`}
          >
            <Droplets className="h-5 w-5" aria-hidden />
            <AutoFurigana text="みず" />
          </button>
        </div>
      )}
      <div
        role="toolbar"
        aria-label={water ? "水をつくる道具" : "道をつくる道具"}
        className="fixed right-0 bottom-[150px] left-0 z-30 mx-auto flex w-fit max-w-[calc(100vw-16px)] items-center gap-0.5 rounded-2xl bg-[rgba(255,250,240,0.97)] px-1.5 py-1 shadow-[0_4px_14px_rgba(59,50,38,0.25)]"
      >
        <ToolButton icon={water ? Droplets : Route} label="ひく" active={mode === "draw"} onClick={() => onMode("draw")} />
        <ToolButton icon={Eraser} label="けす" active={mode === "erase"} onClick={() => onMode("erase")} />
        <ToolButton icon={Hand} label="うごかす" active={mode === "move"} onClick={() => onMode("move")} />
        <span aria-hidden className="mx-0.5 h-8 w-px bg-[#e8dfcf]" />
        <ToolButton icon={Undo2} label="もどす" disabled={!canUndo} onClick={onUndo} />
        <ToolButton icon={Redo2} label="やりなおす" disabled={!canRedo} onClick={onRedo} />
        <span aria-hidden className="mx-0.5 h-8 w-px bg-[#e8dfcf]" />
        <ToolButton icon={Check} label="おわる" onClick={onDone} />
      </div>
    </>
  );
}
