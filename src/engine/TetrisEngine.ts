import { GameEngine } from "./GameEngine";
import type { SoundManager } from "./SoundManager";
import { PIECE_COLORS, type PieceKind } from "../theme/palette";
import { analyze, evaluate, planFor, quality, type Plan } from "./tetris/analysis";
import {
  AdaptiveDirector,
  loadProfile,
  rankOf,
  saveProfile,
  type FlowState,
  type Mode,
  type Profile,
} from "./tetris/director";
import { PieceGenerator, type Rand } from "./tetris/generator";
import {
  COLS,
  KINDS,
  ROWS,
  SHAPES,
  clearFullRows,
  cloneShape,
  collides,
  createBoard,
  dropDistance,
  merge,
  rotateCW,
  type Board,
  type Shape,
} from "./tetris/pieces";

export const TETRIS_ROWS = ROWS;
export const TETRIS_COLS = COLS;
export type { Board, Shape, FlowState, Mode };

export interface ActivePiece {
  shape: Shape;
  color: string;
  x: number;
  y: number;
  /** Index into KINDS. The board stores typeIndex + 1. */
  typeIndex: number;
}

export interface TetrisState {
  board: Board;
  current: ActivePiece;
  /** First of the upcoming pieces. */
  next: ActivePiece;
  /** Upcoming pieces actually shown; shorter as the player's skill grows. */
  queue: ActivePiece[];
  hold: ActivePiece | null;
  canHold: boolean;
  ghostY: number;
  score: number;
  lines: number;
  /** Live difficulty, 1 and up. Moves both ways with how you play. */
  level: number;
  gameOver: boolean;
  paused: boolean;
  flow: FlowState;
  mode: Mode;
  rating: number;
  rank: number;
  tier: string;
  /** 0 to 1 progress to the next rank. */
  rankProgress: number;
  /** Experience earned in this game. */
  gameXp: number;
  games: number;
  best: number;
}

const LINES_POINTS = [0, 100, 300, 500, 800];
const MAX_LOCK_RESETS = 12;
const KICKS = [0, -1, 1, -2, 2];
const MAX_FRAME_MS = 100;

export interface TetrisOptions {
  rand?: Rand;
  /** Start from this profile instead of reading storage (used by tests and simulations). */
  profile?: Profile;
  persist?: boolean;
}

function makePiece(kind: PieceKind): ActivePiece {
  const shape = cloneShape(SHAPES[kind]);
  return {
    shape,
    color: PIECE_COLORS[kind],
    x: Math.floor(COLS / 2) - Math.ceil(shape[0]!.length / 2),
    y: 0,
    typeIndex: KINDS.indexOf(kind),
  };
}

export class TetrisEngine extends GameEngine<TetrisState> {
  private board: Board = createBoard();
  private current: ActivePiece;
  private upcoming: PieceKind[] = [];
  private hold: ActivePiece | null = null;
  private canHold = true;
  private score = 0;
  private lines = 0;
  private gameOver = false;
  private paused = false;
  private gameXp = 0;

  private raf: number | null = null;
  private lastFrame = 0;
  private gravityAcc = 0;
  private lockTimer = 0;
  private lockResets = 0;
  private lowestY = 0;
  private plan: Plan = { best: 0, worst: 0 };

  private readonly sound: Pick<SoundManager, "beep">;
  private readonly director: AdaptiveDirector;
  private readonly generator: PieceGenerator;
  private readonly persist: boolean;

  constructor(sound: Pick<SoundManager, "beep">, options: TetrisOptions = {}) {
    super();
    this.sound = sound;
    this.persist = options.persist ?? true;
    this.director = new AdaptiveDirector(options.profile ?? (this.persist ? loadProfile() : loadFresh()));
    this.generator = new PieceGenerator(options.rand);
    this.director.newGame();
    this.fillQueue();
    this.current = this.takeNext();
    this.afterSpawn();
  }

  /* ------------------------------- public reads ------------------------------- */

  public getState(): TetrisState {
    const d = this.director;
    const { rank, tier, progress } = rankOf(d.profile.xp);
    const queue = this.upcoming.slice(0, d.previewCount).map(makePiece);
    return {
      board: this.board.map((row) => [...row]),
      current: { ...this.current, shape: cloneShape(this.current.shape) },
      next: queue[0]!,
      queue,
      hold: this.hold ? { ...this.hold, shape: cloneShape(this.hold.shape) } : null,
      canHold: this.canHold,
      ghostY: this.current.y + dropDistance(this.board, this.current.shape, this.current.x, this.current.y),
      score: this.score,
      lines: this.lines,
      level: 1 + Math.round(d.level),
      gameOver: this.gameOver,
      paused: this.paused,
      flow: d.flow,
      mode: d.profile.mode,
      rating: d.rating,
      rank,
      tier,
      rankProgress: progress,
      gameXp: this.gameXp,
      games: d.profile.games,
      best: d.profile.best,
    };
  }

  /** Difficulty internals, exposed for tests and tuning. */
  public inspect(): { level: number; skill: number; gravityMs: number; lockDelayMs: number; pressure: number; cleanRate: number } {
    const d = this.director;
    return { level: d.level, skill: d.skill, gravityMs: d.gravityMs, lockDelayMs: d.lockDelayMs, pressure: d.pressure, cleanRate: d.cleanRate };
  }

  /* --------------------------------- lifecycle --------------------------------- */

  public start(): void {
    if (this.gameOver) this.reset();
    this.running = true;
    this.paused = false;
    this.lastFrame = performance.now();
    if (this.raf === null) this.raf = requestAnimationFrame(this.frame);
    this.emit();
  }

  public togglePause(): void {
    if (this.gameOver) return;
    this.paused = !this.paused;
    this.running = !this.paused;
    this.lastFrame = performance.now();
    this.emit();
  }

  public stop(): void {
    super.stop();
    if (this.raf !== null) {
      cancelAnimationFrame(this.raf);
      this.raf = null;
    }
  }

  public destroy(): void {
    this.save();
    super.destroy();
  }

  public reset(): void {
    this.stop();
    this.board = createBoard();
    this.hold = null;
    this.canHold = true;
    this.score = 0;
    this.lines = 0;
    this.gameXp = 0;
    this.gameOver = false;
    this.paused = false;
    this.generator.reset();
    this.director.newGame();
    this.upcoming = [];
    this.fillQueue();
    this.current = this.takeNext();
    this.afterSpawn();
    this.start();
  }

  public setMode(mode: Mode): void {
    this.director.setMode(mode);
    this.save();
    this.emit();
  }

  /* ------------------------------- simulation step ------------------------------- */

  private frame = (now: number): void => {
    this.raf = null;
    if (!this.running) return;
    const dt = Math.min(MAX_FRAME_MS, Math.max(0, now - this.lastFrame));
    this.lastFrame = now;
    this.update(dt);
    if (this.running) this.raf = requestAnimationFrame(this.frame);
  };

  /** Advances gravity and the lock timer by dt milliseconds. Public so a test can drive it without a clock. */
  public update(dt: number): void {
    if (!this.running || this.paused || this.gameOver) return;
    let changed = false;
    const d = this.director;

    if (this.isGrounded()) {
      this.lockTimer += dt;
      if (this.lockTimer >= d.lockDelayMs) {
        this.lockPiece();
        changed = true;
      }
    } else {
      this.lockTimer = 0;
      this.gravityAcc += dt;
      const step = d.gravityMs;
      while (this.gravityAcc >= step && !this.isGrounded()) {
        this.gravityAcc -= step;
        this.current.y += 1;
        this.noteFall();
        changed = true;
      }
      if (this.isGrounded()) this.gravityAcc = 0;
    }
    if (changed) this.emit();
  }

  private isGrounded(): boolean {
    return collides(this.board, this.current.shape, this.current.x, this.current.y + 1);
  }

  private noteFall(): void {
    if (this.current.y > this.lowestY) {
      this.lowestY = this.current.y;
      this.lockResets = 0;
    }
  }

  private touched(): void {
    if (this.isGrounded() && this.lockResets < MAX_LOCK_RESETS) {
      this.lockTimer = 0;
      this.lockResets += 1;
    }
  }

  /* ---------------------------------- pieces ---------------------------------- */

  private fillQueue(): void {
    while (this.upcoming.length < 3) {
      this.upcoming.push(this.generator.next(this.board, this.director.pressure));
    }
  }

  private takeNext(): ActivePiece {
    const kind = this.upcoming.shift()!;
    this.fillQueue();
    return makePiece(kind);
  }

  /** Called whenever a new piece becomes the current one. */
  private afterSpawn(): void {
    this.gravityAcc = 0;
    this.lockTimer = 0;
    this.lockResets = 0;
    this.lowestY = this.current.y;
    this.plan = planFor(this.board, this.current.shape);
  }

  private lockPiece(): void {
    const piece = this.current;

    // How good was this placement, against the best one that was on offer?
    const trial = this.board.map((row) => [...row]);
    merge(trial, piece.shape, piece.x, piece.y);
    const trialLines = clearFullRows(trial);
    const q = quality(this.plan, evaluate(trial, trialLines));

    merge(this.board, piece.shape, piece.x, piece.y);
    this.sound.beep(320, 0.04);
    const cleared = clearFullRows(this.board);

    if (cleared > 0) {
      const points = LINES_POINTS[cleared] ?? cleared * 200;
      this.score += points * (1 + Math.round(this.director.level));
      this.lines += cleared;
      this.sound.beep(220, 0.15);
    }

    this.gameXp += this.director.observe({ q, stackHeight: analyze(this.board).maxHeight }, cleared);

    this.current = this.takeNext();
    this.canHold = true;
    this.afterSpawn();

    if (collides(this.board, this.current.shape, this.current.x, this.current.y)) {
      this.gameOver = true;
      this.running = false;
      this.sound.beep(120, 0.4);
      this.director.endGame(this.score);
      this.save();
      this.stop();
    } else if (this.director.profile.pieces % 10 === 0) {
      this.save();
    }
  }

  private save(): void {
    if (this.persist) saveProfile(this.director.profile);
  }

  /* ---------------------------------- controls ---------------------------------- */

  private live(): boolean {
    return this.running && !this.paused && !this.gameOver;
  }

  public move(direction: -1 | 1): void {
    if (!this.live()) return;
    if (!collides(this.board, this.current.shape, this.current.x + direction, this.current.y)) {
      this.current.x += direction;
      this.touched();
      this.emit();
    }
  }

  public softDrop(): void {
    if (!this.live()) return;
    if (!this.isGrounded()) {
      this.current.y += 1;
      this.score += 1;
      this.noteFall();
      this.gravityAcc = 0;
    } else {
      this.lockPiece();
    }
    this.emit();
  }

  public hardDrop(): void {
    if (!this.live()) return;
    const distance = dropDistance(this.board, this.current.shape, this.current.x, this.current.y);
    this.current.y += distance;
    this.score += distance * 2;
    this.lockPiece();
    this.emit();
  }

  public rotate(): void {
    if (!this.live()) return;
    const rotated = rotateCW(this.current.shape);
    for (const kick of KICKS) {
      if (!collides(this.board, rotated, this.current.x + kick, this.current.y)) {
        this.current.shape = rotated;
        this.current.x += kick;
        this.sound.beep(600, 0.05);
        this.touched();
        this.emit();
        return;
      }
    }
  }

  public holdPiece(): void {
    if (!this.live() || !this.canHold) return;
    const stored = this.hold;
    const outgoing = makePiece(KINDS[this.current.typeIndex]!);
    this.hold = outgoing;
    this.current = stored ? makePiece(KINDS[stored.typeIndex]!) : this.takeNext();
    this.canHold = false;
    this.afterSpawn();
    this.sound.beep(480, 0.06);
    this.emit();
  }
}

function loadFresh(): Profile {
  return { skill: 1.5, pieces: 0, games: 0, xp: 0, best: 0, mode: "measured" };
}
