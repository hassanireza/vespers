import type { PointerEvent, ReactElement } from "react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { GamePageHeader } from "../components/games/GamePageHeader";
import { SoundManager } from "../engine/SoundManager";
import { TETRIS_COLS, TETRIS_ROWS, TetrisEngine, type FlowState, type Mode, type TetrisState } from "../engine/TetrisEngine";
import { MODES } from "../engine/tetris/director";
import { drawBoard, drawPieces } from "./tetris/render";
import { useHoldRepeat } from "./tetris/useHoldRepeat";
import "./NeonBlocksPage.css";

const MAX_CELL = 32;
const MIN_CELL = 18;
const SIDE_W = 104;
const GAP = 14;
const CONTROLS_H = 48 + 12;
const BOTTOM_PAD = 16;

const FLOW_LABEL: Record<FlowState, string> = {
  flow: "In flow",
  bored: "Rising",
  anxious: "Easing",
};

function Icon({ d }: { d: string }): ReactElement {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d={d} />
    </svg>
  );
}

/* Every glyph is drawn symmetrically about (12, 12) so it sits dead centre in its button. */
const ICONS = {
  left: "M14.5 6l-6 6 6 6",
  right: "M9.5 6l6 6-6 6",
  rotate: "M20 12a8 8 0 1 1-2.34-5.66L20 8.7M20 4v4.7h-4.7",
  down: "M12 5v14M6 13l6 6 6-6",
  drop: "M12 4v10M7 10l5 5 5-5M6 20h12",
  hold: "M7 8h11l-3-3.5M17 16H6l3 3.5",
  pause: "M9 6v12M15 6v12",
};

export function NeonBlocksPage(): ReactElement {
  const sound = useMemo(() => new SoundManager(), []);
  const engine = useMemo(() => new TetrisEngine(sound), [sound]);
  const [state, setState] = useState<TetrisState>(() => engine.getState());
  const [soundOn, setSoundOn] = useState(true);
  const [ghost, setGhost] = useState(true);
  const [cell, setCell] = useState(24);

  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const nextRef = useRef<HTMLCanvasElement>(null);
  const holdRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const unsubscribe = engine.subscribe(setState);
    engine.start();
    return () => {
      unsubscribe();
      engine.destroy();
      sound.dispose();
    };
  }, [engine, sound]);

  useEffect(() => {
    sound.setEnabled(soundOn);
  }, [soundOn, sound]);

  // Pause when the page is hidden, so a piece never falls while the player is elsewhere.
  useEffect(() => {
    const onHide = (): void => {
      if (document.hidden && engine.isRunning()) engine.togglePause();
    };
    document.addEventListener("visibilitychange", onHide);
    return () => document.removeEventListener("visibilitychange", onHide);
  }, [engine]);

  /*
   * Size the board once, in whole pixels, from the room that really exists. It is re-measured only when the
   * width changes (rotation, split view) so it can never resize mid-game. On phones the browser toolbar changes
   * innerHeight as you touch the page, so height-only changes are ignored there. On desktop they are honoured.
   */
  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const coarse = window.matchMedia("(pointer: coarse)").matches;
    let lastWidth = -1;

    const measure = (): void => {
      const w = stage.clientWidth;
      const wide = window.innerWidth > 900;
      const top = stage.getBoundingClientRect().top + window.scrollY;
      const reserved = wide ? 32 : CONTROLS_H + BOTTOM_PAD;
      const maxH = window.innerHeight - top - reserved;
      const boardW = w - SIDE_W - GAP;
      const next = Math.floor(Math.min(boardW / TETRIS_COLS, maxH / TETRIS_ROWS, MAX_CELL));
      setCell(Math.max(MIN_CELL, next));
      lastWidth = w;
    };

    measure();
    void document.fonts?.ready.then(measure);

    const ro = new ResizeObserver(() => {
      if (stage.clientWidth !== lastWidth) measure();
    });
    ro.observe(stage);

    const onResize = (): void => {
      if (!coarse || stage.clientWidth !== lastWidth) measure();
    };
    window.addEventListener("resize", onResize);
    window.addEventListener("orientationchange", measure);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", onResize);
      window.removeEventListener("orientationchange", measure);
    };
  }, []);

  useEffect(() => {
    if (canvasRef.current) drawBoard(canvasRef.current, state, cell, ghost);
  }, [state, cell, ghost]);

  const previewCell = Math.max(10, Math.min(14, Math.floor(cell * 0.5)));
  useEffect(() => {
    if (nextRef.current) drawPieces(nextRef.current, state.queue, previewCell, 3);
    if (holdRef.current) drawPieces(holdRef.current, state.hold ? [state.hold] : [], previewCell, 1, !state.canHold);
  }, [state.queue, state.hold, state.canHold, previewCell]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " "].includes(event.key)) event.preventDefault();
      switch (event.key) {
        case "ArrowLeft":
          engine.move(-1);
          break;
        case "ArrowRight":
          engine.move(1);
          break;
        case "ArrowDown":
          engine.softDrop();
          break;
        case "ArrowUp":
        case "x":
        case "X":
          engine.rotate();
          break;
        case " ":
          engine.hardDrop();
          break;
        case "c":
        case "C":
          engine.holdPiece();
          break;
        case "p":
        case "P":
        case "Escape":
          engine.togglePause();
          break;
        default:
          break;
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [engine]);

  /* Touch gestures on the board: tap turns, drag slides, drag down speeds up, flick down drops. */
  const gesture = useRef<{ id: number; x: number; y: number; t: number; lastX: number; lastY: number; moved: boolean } | null>(null);

  const onBoardDown = useCallback((e: PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType === "mouse") return;
    e.currentTarget.setPointerCapture(e.pointerId);
    gesture.current = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), lastX: e.clientX, lastY: e.clientY, moved: false };
  }, []);

  const onBoardMove = useCallback(
    (e: PointerEvent<HTMLCanvasElement>) => {
      const g = gesture.current;
      if (!g || g.id !== e.pointerId) return;
      const step = cell * 0.95;
      while (e.clientX - g.lastX >= step) {
        engine.move(1);
        g.lastX += step;
        g.moved = true;
      }
      while (g.lastX - e.clientX >= step) {
        engine.move(-1);
        g.lastX -= step;
        g.moved = true;
      }
      while (e.clientY - g.lastY >= step * 1.2) {
        engine.softDrop();
        g.lastY += step * 1.2;
        g.moved = true;
      }
    },
    [cell, engine],
  );

  const onBoardUp = useCallback(
    (e: PointerEvent<HTMLCanvasElement>) => {
      const g = gesture.current;
      if (!g || g.id !== e.pointerId) return;
      gesture.current = null;
      const dt = performance.now() - g.t;
      const dy = e.clientY - g.y;
      const dx = e.clientX - g.x;
      if (!g.moved && Math.abs(dx) < 10 && Math.abs(dy) < 10 && dt < 300) engine.rotate();
      else if (dy > 70 && dy / Math.max(dt, 1) > 0.7 && Math.abs(dx) < dy * 0.6) engine.hardDrop();
    },
    [engine],
  );

  const left = useHoldRepeat(useCallback(() => engine.move(-1), [engine]));
  const right = useHoldRepeat(useCallback(() => engine.move(1), [engine]));
  const down = useHoldRepeat(useCallback(() => engine.softDrop(), [engine]), 200, 55);

  const overlay = state.gameOver ? "over" : state.paused ? "paused" : null;
  const modeInfo = MODES.find((m) => m.value === state.mode)!;

  return (
    <>
      <GamePageHeader title="Reliquary" category="Rite I: Accumulation" />

      <section className="game-layout container rq-layout">
        <div className="rq-stage" ref={stageRef}>
          <div className="rq-play">
            <div className="rq-board-wrap">
              <canvas
                ref={canvasRef}
                className="rq-canvas"
                role="img"
                aria-label={`Reliquary board. Score ${state.score}, ${state.lines} lines.`}
                onPointerDown={onBoardDown}
                onPointerMove={onBoardMove}
                onPointerUp={onBoardUp}
                onPointerCancel={() => (gesture.current = null)}
              />
              {overlay ? (
                <div className="rq-overlay" role="status">
                  <strong>{overlay === "over" ? "The vessel is full" : "Paused"}</strong>
                  {overlay === "over" ? (
                    <span>
                      {state.score} points, {state.lines} lines, +{state.gameXp} XP
                    </span>
                  ) : null}
                  <button type="button" className="primary-btn" onClick={() => (overlay === "over" ? engine.reset() : engine.togglePause())}>
                    {overlay === "over" ? "Play again" : "Resume"}
                  </button>
                </div>
              ) : null}
            </div>

            <div className="rq-side" style={{ height: cell * TETRIS_ROWS + 2, width: SIDE_W }}>
              <dl className="rq-readouts">
                <div>
                  <dt>Score</dt>
                  <dd>{state.score}</dd>
                </div>
                <div>
                  <dt>Lines</dt>
                  <dd>{state.lines}</dd>
                </div>
                <div>
                  <dt>Level</dt>
                  <dd>{state.level}</dd>
                </div>
              </dl>
              <div className="rq-slot rq-slot-next">
                <span>Next</span>
                <canvas ref={nextRef} aria-label="Upcoming pieces" />
              </div>
              <div className="rq-slot">
                <span>Hold</span>
                <canvas ref={holdRef} aria-label="Held piece" />
              </div>
              <div className={`rq-flow rq-flow-${state.flow}`} role="status" aria-live="polite">
                <i aria-hidden="true" />
                {FLOW_LABEL[state.flow]}
              </div>
            </div>
          </div>

          <div className="rq-controls" role="group" aria-label="Touch controls">
            <button type="button" aria-label="Move left" {...left}>
              <Icon d={ICONS.left} />
            </button>
            <button type="button" aria-label="Rotate" onClick={() => engine.rotate()}>
              <Icon d={ICONS.rotate} />
            </button>
            <button type="button" aria-label="Move right" {...right}>
              <Icon d={ICONS.right} />
            </button>
            <button type="button" aria-label="Soft drop" {...down}>
              <Icon d={ICONS.down} />
            </button>
            <button type="button" aria-label="Hard drop" onClick={() => engine.hardDrop()}>
              <Icon d={ICONS.drop} />
            </button>
            <button type="button" aria-label="Hold piece" onClick={() => engine.holdPiece()} disabled={!state.canHold}>
              <Icon d={ICONS.hold} />
            </button>
            <button type="button" aria-label={state.paused ? "Resume" : "Pause"} onClick={() => engine.togglePause()}>
              <Icon d={ICONS.pause} />
            </button>
          </div>
        </div>

        <aside className="rq-panel">
          <div className="stat-card rq-rank">
            <span className="stat-label">
              Rank {state.rank} · {state.tier}
            </span>
            <div className="rq-xp" role="progressbar" aria-label="Progress to next rank" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(state.rankProgress * 100)}>
              <i style={{ width: `${Math.round(state.rankProgress * 100)}%` }} />
            </div>
            <dl className="rq-facts">
              <div>
                <dt>Skill</dt>
                <dd>{state.rating}</dd>
              </div>
              <div>
                <dt>Best</dt>
                <dd>{state.best}</dd>
              </div>
              <div>
                <dt>Games</dt>
                <dd>{state.games}</dd>
              </div>
            </dl>
          </div>

          <div className="stat-card">
            <span className="stat-label">Challenge</span>
            <div className="rq-modes" role="radiogroup" aria-label="Challenge">
              {MODES.map((m) => (
                <button
                  key={m.value}
                  type="button"
                  role="radio"
                  aria-checked={state.mode === m.value}
                  className={state.mode === m.value ? "is-active" : ""}
                  onClick={() => engine.setMode(m.value as Mode)}
                >
                  {m.label}
                </button>
              ))}
            </div>
            <p className="rq-blurb">{modeInfo.blurb} The pace, the pieces and the help you get follow how you play.</p>
          </div>

          <div className="panel-buttons">
            <button type="button" className="primary-btn" onClick={() => engine.reset()}>
              Restart
            </button>
            <button type="button" className="glass-btn" onClick={() => engine.togglePause()}>
              {state.paused ? "Resume" : "Pause"}
            </button>
            <div className="rq-toggles">
              <button type="button" className="glass-btn" onClick={() => setSoundOn((v) => !v)} aria-pressed={soundOn}>
                Sound {soundOn ? "on" : "off"}
              </button>
              <button type="button" className="glass-btn" onClick={() => setGhost((v) => !v)} aria-pressed={ghost}>
                Guide {ghost ? "on" : "off"}
              </button>
            </div>
          </div>

          <div className="keybind-help keys-only">
            <h4>Controls</h4>
            <ul>
              <li>
                <kbd>←</kbd> <kbd>→</kbd> Move
              </li>
              <li>
                <kbd>↑</kbd> Rotate
              </li>
              <li>
                <kbd>↓</kbd> Soft drop
              </li>
              <li>
                <kbd>Space</kbd> Hard drop
              </li>
              <li>
                <kbd>C</kbd> Hold piece
              </li>
              <li>
                <kbd>P</kbd> Pause
              </li>
            </ul>
          </div>

          <div className="keybind-help">
            <h4>How it adapts</h4>
            <p>
              Every piece you place is scored against the best placement that was on offer. That rates your skill like an Elo number. The game then
              steers speed, lock time and which pieces arrive so you land clean placements about {Math.round(modeInfo.target * 100)}% of the time:
              hard enough to stay awake, never so hard you sink. Rank grows with XP and is kept on this device.
            </p>
          </div>
        </aside>
      </section>
    </>
  );
}
