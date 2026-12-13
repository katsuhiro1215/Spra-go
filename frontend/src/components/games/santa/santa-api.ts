import { apiFetch } from "@/lib/api";

/** GET /api/games/spru-santa(と、始める・やめる・終えるの答えに入る入口の情報)。docs/design/2026-12-05-spru-santa-design.md */
export type SantaSummary = {
  best_score: number | null;
  real_plays_left: number;
  real_plays_per_day: number;
  seeds: number;
  bonus_available: boolean;
  bonus: number;
  limited: boolean;
  ends_on: string | null;
  days_left: number | null;
};

export type SantaStart = SantaSummary & { play_id: number; seed: number };
export type SantaFinish = SantaSummary & { score: number; delivered: number; seeds_earned: number; bonus: number; rank: number | null };

/** 通信そのものが失敗しても例外にせず null を返す(画面が「保存中」のまま止まらないように) */
async function request<T>(path: string, init?: RequestInit): Promise<T | null> {
  try {
    const response = await apiFetch(path, init);
    return response.ok ? ((await response.json()) as T) : null;
  } catch {
    return null;
  }
}

export function fetchSantaSummary(): Promise<SantaSummary | null> {
  return request<SantaSummary>("/api/games/spru-santa");
}

export function startRealSanta(): Promise<SantaStart | null> {
  return request<SantaStart>("/api/games/spru-santa/plays", { method: "POST" });
}

export function abandonRealSanta(playId: number): Promise<SantaSummary | null> {
  return request<SantaSummary>(`/api/games/spru-santa/plays/${playId}/abandon`, { method: "POST" });
}

export function finishRealSanta(playId: number, score: number, delivered: number): Promise<SantaFinish | null> {
  return request<SantaFinish>(`/api/games/spru-santa/plays/${playId}/finish`, { method: "POST", body: JSON.stringify({ score, delivered }) });
}
