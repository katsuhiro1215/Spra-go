/**
 * サンタ便のスプラの絵(後ろ姿のソリ)。後ろ姿の絵ができるまで、サンタのきせかえの絵を仮に使う。
 * 絵ができたら src を /spru/santa/sled-*.webp に変え、ART_HAS_SLED を true にする(ソリが絵に入るため)
 */
export type SledPose = "straight" | "left" | "right" | "throw" | "bump";

const TEMP = "/spru/costumes/christmas-santa.webp";

export const SLED_SPRITES: Record<SledPose, string> = {
  straight: TEMP,
  left: TEMP,
  right: TEMP,
  throw: TEMP,
  bump: TEMP,
};

/** 絵の中にソリがあるか。false のあいだは、画面側で簡単なソリを3Dで作って足す */
export const ART_HAS_SLED = false;
