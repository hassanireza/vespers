import type { ReactElement } from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { PointerEvent } from "react";
import { GamePageHeader } from "../components/games/GamePageHeader";
import { LifeEngine, type LifePattern, type LifeState } from "../engine/LifeEngine";
import "./NeuralGridPage.css";

const DESKTOP_CELL_SIZE = 20;
const MOBILE_CELL_SIZE = 14;
const CELL_GAP = 2;
const MIN_COLS = 16;
const MIN_ROWS = 12;
const MAX_COLS = 50;
const MAX_ROWS = 28;

function computeGridDimensions(): { rows: number; cols: number; cellSize: number } {
  if (typeof window === "undefined") {
    return { rows: MIN_ROWS, cols: MIN_COLS, cellSize: DESKTOP_CELL_SIZE };
  }

  const isMobile = window.innerWidth < 768;
  const cellSize = isMobile ? MOBILE_CELL_SIZE : DESKTOP_CELL_SIZE;

  const availableWidth = Math.min(window.innerWidth - 2 * 20 - 22, 1000);
  const availableHeight = Math.min(window.innerHeight - 380, isMobile ? 420 : 560);

  const cols = Math.min(
    MAX_COLS,
    Math.max(MIN_COLS, Math.floor(availableWidth / (cellSize + CELL_GAP))),
  );
  const rows = Math.min(
    MAX_ROWS,
    Math.max(MIN_ROWS, Math.floor(availableHeight / (cellSize + CELL_GAP))),
  );

  return { rows, cols, cellSize };
}

const PATTERNS: { value: LifePattern; label: string }[] = [
  { value: "glider", label: "Glider" },
  { value: "pulsar", label: "Pulsar" },
  { value: "glider-gun", label: "Glider Gun" },
];

export function NeuralGridPage(): ReactElement {
  const [dimensions] = useState(computeGridDimensions);
  const engine = useMemo(
    () => new LifeEngine(dimensions.rows, dimensions.cols),
    
    [],
  );
  const [state, setState] = useState<LifeState>(engine.getState());

  useEffect(() => {
    const unsubscribe = engine.subscribe(setState);
    engine.start();
    return () => {
      unsubscribe();
      engine.destroy();
    };
  }, [engine]);

  // Drag to paint: the first cell touched decides whether the stroke draws or erases.
  const paint = useRef<{ id: number; value: 0 | 1; last: string } | null>(null);

  const cellAt = (x: number, y: number): { r: number; c: number } | null => {
    const el = document.elementFromPoint(x, y);
    const target = el instanceof HTMLElement ? el.closest<HTMLElement>("[data-r]") : null;
    if (!target) return null;
    return { r: Number(target.dataset.r), c: Number(target.dataset.c) };
  };

  const applyPaint = (x: number, y: number): void => {
    const p = paint.current;
    if (!p) return;
    const hit = cellAt(x, y);
    if (!hit) return;
    const key = `${hit.r}:${hit.c}`;
    if (key === p.last) return;
    p.last = key;
    engine.setCell(hit.r, hit.c, p.value);
  };

  const onGridDown = (e: PointerEvent<HTMLDivElement>): void => {
    const hit = cellAt(e.clientX, e.clientY);
    if (!hit) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const value: 0 | 1 = state.grid[hit.r]?.[hit.c] ? 0 : 1;
    paint.current = { id: e.pointerId, value, last: "" };
    applyPaint(e.clientX, e.clientY);
  };

  const onGridMove = (e: PointerEvent<HTMLDivElement>): void => {
    if (paint.current?.id === e.pointerId) applyPaint(e.clientX, e.clientY);
  };

  const endPaint = (): void => {
    paint.current = null;
  };

  const cellSizeVar = { "--cell-size": `${dimensions.cellSize}px` } as React.CSSProperties;

  return (
    <>
      <GamePageHeader title="Abyssal Bloom" category="Rite III: Shedding" />

      <section className="game-layout container grid-layout">
        <div className="grid-stage">
          <div className="life-grid-scroll">
            <div
              className="life-grid"
              style={{
                ...cellSizeVar,
                gridTemplateColumns: `repeat(${dimensions.cols}, var(--cell-size))`,
                gridTemplateRows: `repeat(${dimensions.rows}, var(--cell-size))`,
              }}
              role="group"
              aria-label="Cellular automaton board. Tap or drag to place and remove cells."
              onPointerDown={onGridDown}
              onPointerMove={onGridMove}
              onPointerUp={endPaint}
              onPointerCancel={endPaint}
            >
              {state.grid.map((row, r) =>
                row.map((cell, c) => (
                  <span
                    key={`${r}-${c}`}
                    data-r={r}
                    data-c={c}
                    className={`life-cell${cell ? " life-cell-alive" : ""}`}
                  />
                )),
              )}
            </div>
          </div>

          <div className="panel-buttons grid-buttons">
            <button type="button" className="primary-btn" onClick={() => engine.toggle()}>
              {state.playing ? "Pause" : "Play"}
            </button>
            <button type="button" className="glass-btn" onClick={() => engine.randomize()}>
              Randomize
            </button>
            <button type="button" className="glass-btn" onClick={() => engine.clear()}>
              Clear
            </button>
          </div>
        </div>

        <aside className="grid-panel">
          <div className="stat-row">
            <div className="stat-card small">
              <span>Generation</span>
              <strong>{state.generation}</strong>
            </div>
            <div className="stat-card small">
              <span>Population</span>
              <strong>{state.population}</strong>
            </div>
          </div>

          <div className="stat-card">
            <span>Simulation Speed</span>
            <input
              type="range"
              min={40}
              max={400}
              step={10}
              value={440 - state.speedMs}
              onChange={(event) => engine.setSpeed(440 - Number(event.target.value))}
              aria-label="Simulation speed"
            />
            <small className="speed-label">{Math.round(1000 / state.speedMs)} generations / sec</small>
          </div>

          <div className="stat-card">
            <span>Seed Patterns</span>
            <div className="pattern-group">
              {PATTERNS.map((pattern) => (
                <button
                  key={pattern.value}
                  type="button"
                  className="glass-btn pattern-btn"
                  onClick={() => engine.stampPattern(pattern.value)}
                >
                  {pattern.label}
                </button>
              ))}
            </div>
          </div>

          <div className="keybind-help">
            <h4>How it works</h4>
            <p>
              Any live cell with two or three neighbours survives. Any dead cell with
              exactly three live neighbours becomes alive. Every other cell dies or stays
              empty. Tap or drag across cells to place or erase them, even while the simulation is running.
            </p>
          </div>
        </aside>
      </section>
    </>
  );
}
