/**
 * The adaptive director: decides how hard Reliquary is, from how the person is actually playing.
 *
 * It combines four ideas from the Theory Gambit game library:
 *
 *  1. Skill as a hidden rating (Elo / dynamic-difficulty `Challenge`).
 *     chance(d) = 1 / (1 + e^(d - skill)). After each piece, skill moves by K * (result - chance),
 *     so a surprising result moves it a lot and an expected one barely moves it. K shrinks with
 *     experience (the Glicko idea: a rating you are sure of should move less).
 *
 *  2. A target success rate (`Challenge.level`). The level that gives the chosen chance of
 *     doing well is  d* = skill - ln(T / (1 - T)).  T is the mode: Gentle 0.80, Measured 0.70, Relentless 0.58.
 *
 *  3. The thermostat (`thermostat()` in dynamic-difficulty). A clean piece nudges a correction
 *     up by (1 - T), a poor one nudges it down by T, so the long-run clean rate settles at T even
 *     when the skill estimate is off. This is the integral term of a controller.
 *
 *  4. Flow (flow-theory). Challenge close to skill is flow; far below is boredom, far above is anxiety.
 *     The state is shown to the player and it drives piece selection (see generator.ts) and a rescue
 *     rule that eases off before the stack reaches the ceiling.
 */

export type Mode = "gentle" | "measured" | "relentless";
export type FlowState = "bored" | "flow" | "anxious";

export const MODES: readonly { value: Mode; label: string; target: number; blurb: string }[] = [
  { value: "gentle", label: "Gentle", target: 0.8, blurb: "Mostly clean runs. The pace waits for you." },
  { value: "measured", label: "Measured", target: 0.7, blurb: "Balanced. Pressure rises as you improve." },
  { value: "relentless", label: "Relentless", target: 0.58, blurb: "Pushes you just past comfort." },
];

export const MIN_LEVEL = 0;
export const MAX_LEVEL = 10;
/** A placement this close to the best on offer counts as clean. */
export const CLEAN_Q = 0.8;
const BAND = 1.2;
const BIAS_LIMIT = 2.5;
const BIAS_RATE = 0.06;
const WARMUP_PIECES = 12;
const EMA = 0.12;

export interface Profile {
  skill: number;
  pieces: number;
  games: number;
  xp: number;
  best: number;
  mode: Mode;
}

export const FRESH_PROFILE: Profile = { skill: 1.5, pieces: 0, games: 0, xp: 0, best: 0, mode: "measured" };

const STORE_KEY = "vespers.reliquary.profile.v1";

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

export function loadProfile(): Profile {
  try {
    const raw = window.localStorage.getItem(STORE_KEY);
    if (!raw) return { ...FRESH_PROFILE };
    const p = JSON.parse(raw) as Partial<Profile>;
    const num = (v: unknown, fallback: number): number => (typeof v === "number" && Number.isFinite(v) ? v : fallback);
    const mode: Mode = p.mode === "gentle" || p.mode === "relentless" ? p.mode : "measured";
    return {
      skill: clamp(num(p.skill, FRESH_PROFILE.skill), 0, 10),
      pieces: Math.max(0, num(p.pieces, 0)),
      games: Math.max(0, num(p.games, 0)),
      xp: Math.max(0, num(p.xp, 0)),
      best: Math.max(0, num(p.best, 0)),
      mode,
    };
  } catch {
    return { ...FRESH_PROFILE };
  }
}

export function saveProfile(p: Profile): void {
  try {
    window.localStorage.setItem(STORE_KEY, JSON.stringify(p));
  } catch {
    /* Private mode or storage blocked: the game still works, it just forgets. */
  }
}

/* ---------------------------------- XP and rank ---------------------------------- */

const TIERS = ["Novice", "Initiate", "Acolyte", "Adept", "Warden", "Keeper", "Archivist", "Sage"] as const;

/** XP needed to reach a rank. Rank 1 is free; the curve is quadratic so early ranks come quickly. */
export const xpForRank = (rank: number): number => 60 * (rank - 1) * (rank - 1);

export function rankOf(xp: number): { rank: number; tier: string; progress: number } {
  const rank = Math.floor(Math.sqrt(xp / 60)) + 1;
  const lo = xpForRank(rank);
  const hi = xpForRank(rank + 1);
  return {
    rank,
    tier: TIERS[Math.min(TIERS.length - 1, Math.floor((rank - 1) / 2))]!,
    progress: clamp((xp - lo) / (hi - lo), 0, 1),
  };
}

/* ---------------------------------- director ---------------------------------- */

export interface Observation {
  /** 0 to 1 placement quality against the best placement on offer. */
  q: number;
  /** Height of the tallest column after the piece landed, 0 to 20. */
  stackHeight: number;
}

export class AdaptiveDirector {
  profile: Profile;
  /** Current challenge, 0 to 10. Drives gravity, lock delay and piece selection. */
  level: number;
  private bias = 0;
  /** Running share of clean pieces, the thing the thermostat steers to the target. */
  private clean = 0.7;
  private gamePieces = 0;
  private danger = 0;

  constructor(profile: Profile) {
    this.profile = { ...profile };
    this.clean = this.target;
    this.level = this.baseLevel();
  }

  get target(): number {
    return MODES.find((m) => m.value === this.profile.mode)!.target;
  }

  get skill(): number {
    return this.profile.skill;
  }

  /** Human readable rating, like an Elo number. */
  get rating(): number {
    return Math.round(800 + 160 * this.profile.skill);
  }

  /** Chance of a clean piece at challenge d for this skill (logistic, as in `Challenge.chance`). */
  chance(d: number): number {
    return 1 / (1 + Math.exp(d - this.profile.skill));
  }

  /** The challenge at which a clean piece happens with the target chance (`Challenge.level`). */
  private baseLevel(): number {
    const T = this.target;
    return this.profile.skill - Math.log(T / (1 - T));
  }

  setMode(mode: Mode): void {
    this.profile.mode = mode;
    this.bias = 0;
    this.clean = this.target;
    this.retarget(true);
  }

  newGame(): void {
    this.gamePieces = 0;
    this.danger = 0;
    this.bias = clamp(this.bias * 0.5, -BIAS_LIMIT, BIAS_LIMIT);
    this.clean = this.target;
    this.retarget(true);
  }

  /** Smoothed clean rate, for display and for piece selection. */
  get cleanRate(): number {
    return this.clean;
  }

  /** How strongly the generator should lean harder (>0) or kinder (<0). Range about -2.5 to 1.5. */
  get pressure(): number {
    if (this.danger >= 2) return -2.5;
    if (this.danger === 1) return Math.min(-0.8, 4 * (this.clean - this.target));
    return clamp(4 * (this.clean - this.target), -1.5, 1.5);
  }

  get flow(): FlowState {
    if (this.danger >= 1 || this.clean < this.target - 0.2) return "anxious";
    if (this.clean > this.target + 0.16 && this.gamePieces > WARMUP_PIECES) return "bored";
    // The model view (challenge versus skill) can also break flow on its own.
    const gap = this.level - this.profile.skill;
    if (gap > BAND + 1.2) return "anxious";
    return "flow";
  }

  /** Feed one placed piece. Returns the experience it earned. */
  observe(o: Observation, linesCleared: number): number {
    const p = this.profile;
    const clean = o.q >= CLEAN_Q;

    // 1. Elo style rating update. Result is spread so a 60% placement scores 0 and a perfect one scores 1.
    const result = clamp((o.q - 0.6) / 0.4, 0, 1);
    const K = Math.max(0.05, 0.18 / (1 + p.pieces / 150));
    p.skill = clamp(p.skill + K * (result - this.chance(this.level)), 0, 10);
    p.pieces += 1;
    this.gamePieces += 1;

    // 2. Thermostat: a clean piece nudges up by (1 - T), a poor one down by T.
    const T = this.target;
    this.bias = clamp(this.bias + BIAS_RATE * (clean ? 1 - T : -T), -BIAS_LIMIT, BIAS_LIMIT);
    this.clean += EMA * ((clean ? 1 : 0) - this.clean);

    // 3. Rescue: ease off well before the ceiling.
    this.danger = o.stackHeight >= 15 ? 2 : o.stackHeight >= 12 ? 1 : 0;

    this.retarget(false);

    const xp = linesCleared * linesCleared * 8 + Math.round(o.q * 4) + (clean ? 1 : 0);
    p.xp += xp;
    return xp;
  }

  private retarget(snap: boolean): void {
    let goal = this.baseLevel() + this.bias;
    // Warm up: the first pieces of a game are gentler.
    goal -= 1.5 * Math.max(0, 1 - this.gamePieces / WARMUP_PIECES);
    if (this.danger >= 2) goal -= 2.5;
    else if (this.danger === 1) goal -= 1;
    goal = clamp(goal, MIN_LEVEL, MAX_LEVEL);
    if (snap) this.level = goal;
    else this.level += clamp(goal - this.level, -0.5, 0.35) * 0.4;
  }

  /** Called when a game ends. Keeps the best score and counts the game. */
  endGame(score: number): void {
    this.profile.games += 1;
    this.profile.best = Math.max(this.profile.best, score);
    // A finished game is a small stable data point: lose a bit of certainty about the bias.
    this.bias *= 0.8;
  }

  /* ----------------------------- difficulty mapping ----------------------------- */

  /** Milliseconds per row of gravity. */
  get gravityMs(): number {
    return clamp(1000 * Math.pow(0.79, this.level), 85, 1000);
  }

  /** How long a piece may rest on the stack before it locks. Kinder at low levels. */
  get lockDelayMs(): number {
    return clamp(620 - 42 * this.level, 180, 620);
  }

  /** How many upcoming pieces are shown. Help fades as skill grows. */
  get previewCount(): 1 | 2 | 3 {
    const s = this.profile.skill;
    return s < 3 ? 3 : s < 6 ? 2 : 1;
  }
}
