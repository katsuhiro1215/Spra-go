/** 画面ごとに鳴らすBGMを決める(音の方針: company/spra/spra-theme/docs/2026-10-05-spra-go-audio-list.md)。
 * - "home": ホームの曲(町・学ぶ・世界・ショップ・バッグなど、ゆっくり過ごす画面)
 * - "minigame": ミニゲーム(スプラキャッチ・国旗キャッチ・国旗パズル)の曲
 * - "swim": スプラスイム専用の曲(2026-11-10。海の中らしい、ふわふわした曲)
 * - "santaStart" / "santaPlay" / "santaGoal": スプラのサンタ便(2026-12-13)。はじめの画面・遊んでいる間・結果の画面。画面を開いたときは santaStart で、遊びの切り替えは santa-page が決める
 * - "space": 宇宙(うちゅう旅行・宇宙パズル・うちゅうずかん)の曲
 * - "page": その画面が自分でBGMを決める(クイズ。クイズの曲を鳴らし、出るときに止める)
 * - "none": BGMなし(ログイン・登録・Owner/Adminなど。鳴っていたら止める)
 */
export type BgmTrack = "home" | "quiz" | "minigame" | "swim" | "space" | "santaStart" | "santaPlay" | "santaGoal";
export type BgmRouteKind = Exclude<BgmTrack, "quiz"> | "page" | "none";

const HOME_EXACT = new Set(["/", "/learn", "/world", "/shop", "/bag", "/profiles", "/passport", "/trip", "/zukan", "/words", "/family"]);
const HOME_PREFIXES = ["/travel/"];
const PAGE_PREFIXES = ["/play/", "/quiz/", "/review", "/world/"];
const SPACE_PATHS = new Set(["/games/space-trip", "/games/puzzle-space", "/space/cards"]);
const SWIM_PATHS = new Set(["/games/spru-swim"]);
const SANTA_PATHS = new Set(["/games/spru-santa"]);

export function bgmForPath(pathname: string): BgmRouteKind {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  if (HOME_EXACT.has(path)) return "home";
  if (SPACE_PATHS.has(path)) return "space";
  if (SWIM_PATHS.has(path)) return "swim";
  if (SANTA_PATHS.has(path)) return "santaStart";
  if (path.startsWith("/games/")) return "minigame";
  if (PAGE_PREFIXES.some((prefix) => path === prefix.replace(/\/$/, "") || path.startsWith(prefix))) return "page";
  if (HOME_PREFIXES.some((prefix) => path.startsWith(prefix))) return "home";
  return "none";
}
