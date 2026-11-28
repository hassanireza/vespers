/**
 * Single source of truth for colour in canvas and SVG code.
 * The same values are mirrored as CSS custom properties in styles/variables.css.
 *
 * Method: pigments, not neon. Every hue sits at a similar OKLCH chroma (0.075 to 0.13)
 * and a lightness between 0.58 and 0.86, so each piece reads clearly on the near-black
 * ground while staying quiet next to the bone coloured type. Lightness is spread on
 * purpose (J darkest, O lightest) so pieces stay apart for people with colour-vision
 * deficiency. Every colour has at least 4.6:1 contrast against the ground.
 */
export const GROUND = "#08090a";
export const BONE = "#e9e4d8";

export type PieceKind = "I" | "O" | "T" | "S" | "Z" | "J" | "L";

/** Classic hue families (cyan, yellow, purple, green, red, blue, orange) so players keep their colour memory. */
export const PIECE_COLORS: Record<PieceKind, string> = {
  I: "#88d3d7", // verdigris
  O: "#e5d183", // orpiment
  T: "#c797cf", // murex
  S: "#86c387", // malachite
  Z: "#cf6963", // vermilion
  J: "#5279c1", // lapis
  L: "#e69f68", // ember
};

/** Covenant marks: a warm and a cool hue, complementary, so X and O never rely on shape alone. */
export const MARK_X = "#eab26b";
export const MARK_O = "#65c1cf";
export const MARK_WIN = "#85b996";

/** Abyssal Bloom living cell. */
export const BLOOM = "#6fb1be";
