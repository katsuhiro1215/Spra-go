import { apiFetch } from "@/lib/api";

import type { Edit } from "../roads/road-edit";
import type { Tile } from "../types";

/** 水を引く・消すをサーバーに送る(docs/design/2026-12-08-town-water-design.md 5-4)。全部通るか、全部通らないか */
export async function sendWater(edit: Edit): Promise<{ ok: true; custom: Tile[] } | { ok: false; message: string }> {
  const res = await apiFetch("/api/world/water", { method: "POST", body: JSON.stringify(edit) }).catch(() => null);
  if (!res) return { ok: false, message: "通信エラーが発生しました。" };
  const data = await res.json().catch(() => ({}));
  if (!res.ok) return { ok: false, message: data.message ?? "水をひけなかったよ。" };
  return { ok: true, custom: data.custom_water as Tile[] };
}
