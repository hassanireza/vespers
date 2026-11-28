import { BONE, GROUND } from "../../theme/palette";
import { TETRIS_COLS, TETRIS_ROWS, type ActivePiece, type TetrisState } from "../../engine/TetrisEngine";
import { colorOfCell } from "../../engine/tetris/pieces";

interface Tones {
  light: string;
  base: string;
  dark: string;
}

const toneCache = new Map<string, Tones>();

function mix(hex: string, target: number, amount: number): string {
  const n = parseInt(hex.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(v + (target - v) * amount));
  return `rgb(${ch[0]}, ${ch[1]}, ${ch[2]})`;
}

function tones(hex: string): Tones {
  let t = toneCache.get(hex);
  if (!t) {
    t = { light: mix(hex, 255, 0.34), base: hex, dark: mix(hex, 0, 0.38) };
    toneCache.set(hex, t);
  }
  return t;
}

/** One block: flat pigment, lit from above (matching the hero frame), edged with a darker shade of its own hue. */
export function paintBlock(ctx: CanvasRenderingContext2D, px: number, py: number, size: number, color: string, alpha = 1): void {
  const t = tones(color);
  const inset = 0.5;
  const s = size - inset * 2;
  const bevel = Math.max(1, Math.round(size / 10));
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = t.base;
  ctx.fillRect(px + inset, py + inset, s, s);
  ctx.fillStyle = t.light;
  ctx.globalAlpha = alpha * 0.55;
  ctx.fillRect(px + inset, py + inset, s, bevel);
  ctx.fillRect(px + inset, py + inset, bevel, s);
  ctx.fillStyle = t.dark;
  ctx.globalAlpha = alpha * 0.55;
  ctx.fillRect(px + inset, py + size - inset - bevel, s, bevel);
  ctx.fillRect(px + size - inset - bevel, py + inset, bevel, s);
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = t.dark;
  ctx.lineWidth = 1;
  ctx.strokeRect(px + inset, py + inset, s, s);
  ctx.restore();
}

export function fitCanvas(canvas: HTMLCanvasElement, cssW: number, cssH: number): CanvasRenderingContext2D | null {
  const dpr = Math.max(1, Math.min(3, window.devicePixelRatio || 1));
  const w = Math.round(cssW * dpr);
  const h = Math.round(cssH * dpr);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  canvas.style.width = `${cssW}px`;
  canvas.style.height = `${cssH}px`;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return ctx;
}

export function drawBoard(canvas: HTMLCanvasElement, state: TetrisState, cell: number, showGhost: boolean): void {
  const ctx = fitCanvas(canvas, TETRIS_COLS * cell, TETRIS_ROWS * cell);
  if (!ctx) return;
  const w = TETRIS_COLS * cell;
  const h = TETRIS_ROWS * cell;

  ctx.fillStyle = GROUND;
  ctx.fillRect(0, 0, w, h);

  // Empty cells, same tint as the hero demo and the carousel art.
  ctx.fillStyle = "rgba(233, 228, 216, 0.045)";
  for (let r = 0; r < TETRIS_ROWS; r += 1) {
    for (let c = 0; c < TETRIS_COLS; c += 1) ctx.fillRect(c * cell + 1, r * cell + 1, cell - 2, cell - 2);
  }

  state.board.forEach((row, r) => {
    row.forEach((value, c) => {
      if (value) paintBlock(ctx, c * cell, r * cell, cell, colorOfCell(value));
    });
  });

  const piece = state.current;
  if (showGhost && !state.gameOver && state.ghostY > piece.y) {
    ctx.save();
    ctx.strokeStyle = piece.color;
    ctx.globalAlpha = 0.5;
    ctx.lineWidth = 1.5;
    piece.shape.forEach((row, r) =>
      row.forEach((v, c) => {
        if (v) ctx.strokeRect((piece.x + c) * cell + 2, (state.ghostY + r) * cell + 2, cell - 4, cell - 4);
      }),
    );
    ctx.restore();
  }

  if (!state.gameOver) {
    piece.shape.forEach((row, r) =>
      row.forEach((v, c) => {
        if (v) paintBlock(ctx, (piece.x + c) * cell, (piece.y + r) * cell, cell, piece.color);
      }),
    );
  }

  if (state.paused || state.gameOver) {
    ctx.fillStyle = "rgba(8, 9, 10, 0.78)";
    ctx.fillRect(0, 0, w, h);
  }
}

/** Draws pieces stacked vertically, centred, on a small canvas. */
export function drawPieces(canvas: HTMLCanvasElement, pieces: ActivePiece[], cell: number, slots: number, dim = false): void {
  const slotH = cell * 3;
  const w = cell * 4 + 8;
  const ctx = fitCanvas(canvas, w, slotH * slots);
  if (!ctx) return;
  ctx.clearRect(0, 0, w, slotH * slots);
  pieces.forEach((piece, i) => {
    const pw = piece.shape[0]!.length * cell;
    const ph = piece.shape.length * cell;
    const ox = Math.round((w - pw) / 2);
    const oy = Math.round(i * slotH + (slotH - ph) / 2);
    piece.shape.forEach((row, r) =>
      row.forEach((v, c) => {
        if (v) paintBlock(ctx, ox + c * cell, oy + r * cell, cell, piece.color, dim ? 0.4 : i === 0 ? 1 : 0.75);
      }),
    );
  });
}

export const LABEL_COLOR = BONE;
