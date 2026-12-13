/**
 * サンタ便のスプラの絵(後ろ姿のソリ。640x720、ソリの底が下の中央)。
 * bump(ぶつかった)は、再生成した絵が届くまで、まっすぐの絵を使う(ぶつかった動きは画面側で、はねる・ゆれるで出している)
 */
export type SledPose = "straight" | "left" | "right" | "throw" | "bump";

export const SLED_SPRITES: Record<SledPose, string> = {
  straight: "/spru/santa/sled-straight.webp",
  left: "/spru/santa/sled-left.webp",
  right: "/spru/santa/sled-right.webp",
  throw: "/spru/santa/sled-throw.webp",
  bump: "/spru/santa/sled-bump.webp",
};

export const SLED_ART_ASPECT = 640 / 720;

/** 絵の中にソリがあるか。false のあいだは、画面側で簡単なソリを3Dで作って足す */
export const ART_HAS_SLED = true;
