import { PIECE_COLORS, type PieceKind } from "../../theme/palette";

export type Shape = number[][];
export type Board = number[][];

export const ROWS = 20;
export const COLS = 10;

/** Cell value i + 1 on the board is KINDS[i]. */
export const KINDS: readonly PieceKind[] = ["I", "J", "L", "O", "S", "T", "Z"];

export const SHAPES: Record<PieceKind, Shape> = {
  I: [[1, 1, 1, 1]],
  J: [
    [2, 0, 0],
    [2, 2, 2],
  ],
  L: [
    [0, 0, 3],
    [3, 3, 3],
  ],
  O: [
    [4, 4],
    [4, 4],
  ],
  S: [
    [0, 5, 5],
    [5, 5, 0],
  ],
  T: [
    [0, 6, 0],
    [6, 6, 6],
  ],
  Z: [
    [7, 7, 0],
    [0, 7, 7],
  ],
};

export function colorOfCell(value: number): string {
  const kind = KINDS[value - 1];
  return kind ? PIECE_COLORS[kind] : "transparent";
}

export function createBoard(): Board {
  return Array.from({ length: ROWS }, () => new Array<number>(COLS).fill(0));
}

export function cloneShape(shape: Shape): Shape {
  return shape.map((row) => [...row]);
}

export function rotateCW(shape: Shape): Shape {
  const rows = shape.length;
  const cols = shape[0]!.length;
  const out: Shape = Array.from({ length: cols }, () => new Array<number>(rows).fill(0));
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) out[c]![rows - 1 - r] = shape[r]![c]!;
  }
  return out;
}

export function collides(board: Board, shape: Shape, x: number, y: number): boolean {
  for (let r = 0; r < shape.length; r += 1) {
    const row = shape[r]!;
    for (let c = 0; c < row.length; c += 1) {
      if (!row[c]) continue;
      const bx = x + c;
      const by = y + r;
      if (bx < 0 || bx >= COLS || by >= ROWS) return true;
      if (by >= 0 && board[by]![bx]) return true;
    }
  }
  return false;
}

export function merge(board: Board, shape: Shape, x: number, y: number): void {
  for (let r = 0; r < shape.length; r += 1) {
    for (let c = 0; c < shape[r]!.length; c += 1) {
      const v = shape[r]![c]!;
      if (v && y + r >= 0) board[y + r]![x + c] = v;
    }
  }
}

/** Removes full rows in place and returns how many there were. */
export function clearFullRows(board: Board): number {
  let cleared = 0;
  for (let r = ROWS - 1; r >= 0; r -= 1) {
    if (board[r]!.every((cell) => cell !== 0)) {
      board.splice(r, 1);
      board.unshift(new Array<number>(COLS).fill(0));
      cleared += 1;
      r += 1;
    }
  }
  return cleared;
}

export function dropDistance(board: Board, shape: Shape, x: number, y: number): number {
  let d = 0;
  while (!collides(board, shape, x, y + d + 1)) d += 1;
  return d;
}
