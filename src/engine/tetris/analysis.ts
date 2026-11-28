import { COLS, ROWS, SHAPES, clearFullRows, collides, merge, rotateCW, type Board, type Shape } from "./pieces";
import type { PieceKind } from "../../theme/palette";

export interface BoardStats {
  aggregateHeight: number;
  maxHeight: number;
  holes: number;
  bumpiness: number;
}

export function analyze(board: Board): BoardStats {
  const heights = new Array<number>(COLS).fill(0);
  let holes = 0;
  for (let c = 0; c < COLS; c += 1) {
    let seen = false;
    for (let r = 0; r < ROWS; r += 1) {
      if (board[r]![c]) {
        if (!seen) {
          heights[c] = ROWS - r;
          seen = true;
        }
      } else if (seen) {
        holes += 1;
      }
    }
  }
  let aggregateHeight = 0;
  let bumpiness = 0;
  let maxHeight = 0;
  for (let c = 0; c < COLS; c += 1) {
    aggregateHeight += heights[c]!;
    maxHeight = Math.max(maxHeight, heights[c]!);
    if (c > 0) bumpiness += Math.abs(heights[c]! - heights[c - 1]!);
  }
  return { aggregateHeight, maxHeight, holes, bumpiness };
}

/**
 * Board value after a placement. Weights are the El-Tetris set (Lee, 2013),
 * fitted by a genetic search: it rewards cleared rows and punishes height, holes and ragged surfaces.
 */
export function evaluate(board: Board, linesCleared: number): number {
  const s = analyze(board);
  return -0.510066 * s.aggregateHeight + 0.760666 * linesCleared - 0.35663 * s.holes - 0.184483 * s.bumpiness;
}

export interface Placement {
  shape: Shape;
  x: number;
  y: number;
  score: number;
  lines: number;
}

function uniqueRotations(shape: Shape): Shape[] {
  const seen = new Set<string>();
  const out: Shape[] = [];
  let s = shape;
  for (let i = 0; i < 4; i += 1) {
    const key = s.map((row) => row.map((v) => (v ? 1 : 0)).join("")).join("/");
    if (!seen.has(key)) {
      seen.add(key);
      out.push(s);
    }
    s = rotateCW(s);
  }
  return out;
}

/** Every resting place for a piece with its after-the-fact value. */
export function placements(board: Board, shape: Shape): Placement[] {
  const out: Placement[] = [];
  for (const rot of uniqueRotations(shape)) {
    const width = rot[0]!.length;
    for (let x = 0; x <= COLS - width; x += 1) {
      if (collides(board, rot, x, 0)) continue;
      let y = 0;
      while (!collides(board, rot, x, y + 1)) y += 1;
      const copy = board.map((row) => [...row]);
      merge(copy, rot, x, y);
      const lines = clearFullRows(copy);
      out.push({ shape: rot, x, y, score: evaluate(copy, lines), lines });
    }
  }
  return out;
}

export interface Plan {
  best: number;
  worst: number;
}

export function planFor(board: Board, shape: Shape): Plan {
  const all = placements(board, shape);
  if (all.length === 0) return { best: 0, worst: 0 };
  let best = -Infinity;
  let worst = Infinity;
  for (const p of all) {
    if (p.score > best) best = p.score;
    if (p.score < worst) worst = p.score;
  }
  return { best, worst };
}

/** How good the piece's best landing is on this board. Used to decide which piece to hand out. */
export function fitOf(board: Board, kind: PieceKind): number {
  return planFor(board, SHAPES[kind]).best;
}

/** 0 to 1: how close a chosen placement was to the best one on offer (1 = best, 0 = worst). */
export function quality(plan: Plan, chosen: number): number {
  const spread = plan.best - plan.worst;
  if (spread < 1e-9) return 1;
  return Math.min(1, Math.max(0, (chosen - plan.worst) / spread));
}
