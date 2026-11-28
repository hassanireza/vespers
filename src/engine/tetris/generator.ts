import { fitOf } from "./analysis";
import { KINDS, type Board } from "./pieces";
import type { PieceKind } from "../../theme/palette";

export type Rand = () => number;

/**
 * Chooses the next piece. Not a plain random draw and not a plain bag:
 *
 *  - Each kind is scored by how well it fits the board right now (the best landing, using the same
 *    board value the quality meter uses).
 *  - Scores become weights with a softmax: weight = e^(-pressure * z), where z is the fit
 *    standardised across the seven kinds. Pressure above 0 favours awkward pieces, below 0 favours helpful ones.
 *    This is an exploration/exploitation dial, like the epsilon in the contextual-bandit game.
 *  - Fairness guards keep it from ever feeling rigged: droughts are corrected, repeats and S/Z floods are
 *    damped, and three hostile pieces in a row force a kind one (the loss-streak rule from the
 *    loss-aversion game).
 */
export class PieceGenerator {
  private since: Record<PieceKind, number> = { I: 0, J: 0, L: 0, O: 0, S: 0, T: 0, Z: 0 };
  private history: PieceKind[] = [];
  private hostileRun = 0;
  private readonly rand: Rand;

  constructor(rand: Rand = Math.random) {
    this.rand = rand;
  }

  reset(): void {
    this.since = { I: 0, J: 0, L: 0, O: 0, S: 0, T: 0, Z: 0 };
    this.history = [];
    this.hostileRun = 0;
  }

  next(board: Board, pressure: number): PieceKind {
    const fits = KINDS.map((k) => fitOf(board, k));
    const mean = fits.reduce((a, b) => a + b, 0) / fits.length;
    const sd = Math.sqrt(fits.reduce((a, b) => a + (b - mean) * (b - mean), 0) / fits.length) || 1;
    const z = fits.map((f) => (f - mean) / sd);

    const lastTwo = this.history.slice(-2);
    const sz = this.history.slice(-3).filter((k) => k === "S" || k === "Z").length;
    const weights = KINDS.map((kind, i) => {
      let w = Math.exp(-pressure * z[i]!);
      const drought = Math.max(0, this.since[kind] - 6);
      w *= 1 + 0.3 * drought;
      if (lastTwo.length === 2 && lastTwo[0] === kind && lastTwo[1] === kind) w *= 0.05;
      else if (lastTwo[1] === kind) w *= 0.45;
      if ((kind === "S" || kind === "Z") && sz >= 2) w *= 0.12;
      if (this.hostileRun >= 3 && z[i]! < 0) w *= 0.02;
      return w;
    });

    const total = weights.reduce((a, b) => a + b, 0);
    let roll = this.rand() * total;
    let pick = KINDS.length - 1;
    for (let i = 0; i < weights.length; i += 1) {
      roll -= weights[i]!;
      if (roll <= 0) {
        pick = i;
        break;
      }
    }

    const kind = KINDS[pick]!;
    this.hostileRun = z[pick]! < -0.4 ? this.hostileRun + 1 : 0;
    for (const k of KINDS) this.since[k] += 1;
    this.since[kind] = 0;
    this.history.push(kind);
    if (this.history.length > 8) this.history.shift();
    return kind;
  }
}
