import type { ReactElement, RefObject } from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { GAMES } from "../../data/games";
import { LifeEngine, type LifeState } from "../../engine/LifeEngine";
import "./Hero.css";

const DEMO_SPEED_MS = 260;
const CELL_PX = 16;
const GAP_PX = 2;
const MIN_DIM = 6;

interface Dims {
  rows: number;
  cols: number;
}

/** Fits whole cells into the space the frame really has, so the grid can never spill out of it. */
function useFittedGrid(ref: RefObject<HTMLDivElement | null>): Dims | null {
  const [dims, setDims] = useState<Dims | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = (): void => {
      const style = getComputedStyle(el);
      const w = el.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
      const h = el.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
      const cols = Math.max(MIN_DIM, Math.floor((w + GAP_PX) / (CELL_PX + GAP_PX)));
      const rows = Math.max(MIN_DIM, Math.floor((h + GAP_PX) / (CELL_PX + GAP_PX)));
      setDims((prev) => (prev && prev.cols === cols && prev.rows === rows ? prev : { rows, cols }));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref]);

  return dims;
}

export function Hero(): ReactElement {
  const navigate = useNavigate();
  const bodyRef = useRef<HTMLDivElement>(null);
  const dims = useFittedGrid(bodyRef);
  const [demoState, setDemoState] = useState<LifeState | null>(null);

  const handleSurpriseMe = useCallback(() => {
    const randomGame = GAMES[Math.floor(Math.random() * GAMES.length)];
    navigate(randomGame.route);
  }, [navigate]);

  useEffect(() => {
    if (!dims) return;
    const engine = new LifeEngine(dims.rows, dims.cols);
    engine.setSpeed(DEMO_SPEED_MS);

    const unsubscribe = engine.subscribe(setDemoState);
    engine.start();
    engine.play();

    const reseed = window.setInterval(() => {
      if (engine.getState().population < 6) {
        engine.randomize(0.32);
        engine.play();
      }
    }, 4000);

    return () => {
      window.clearInterval(reseed);
      unsubscribe();
      engine.destroy();
    };
  }, [dims]);

  return (
    <header className="hero">
      <div className="hero-content container">
        <div className="hero-text">
          <span className="tag">Three Rites, Rendered in Bone and Shadow</span>

          <h1>
            Nothing arrives
            <br />
            unchanged.
          </h1>

          <p>
            Vespers is a small collection of quiet games, stripped of ornament and
            lit like conservation photography. No accounts, no downloads, no
            ceremony beyond the one already on the screen. Choose a rite below.
          </p>

          <div className="hero-buttons">
            <a href="#games" className="primary-btn">
              Begin
            </a>

            <button className="glass-btn" onClick={handleSurpriseMe} type="button">
              Choose for Me
            </button>
          </div>
        </div>

        <div className="hero-frame" aria-hidden="true">
          <div className="hero-frame-inner">
            <div className="hero-screen">
              <div className="hero-screen-bar">
                <span className="hero-screen-dot" />
                <span className="hero-screen-dot" />
                <span className="hero-screen-dot" />
                <span className="hero-screen-label">abyssal-bloom.demo</span>
              </div>

              <div className="hero-screen-body" ref={bodyRef}>
                {dims && demoState && demoState.cols === dims.cols && demoState.rows === dims.rows ? (
                  <div
                    className="hero-screen-grid"
                    style={{
                      gridTemplateColumns: `repeat(${dims.cols}, ${CELL_PX}px)`,
                      gridTemplateRows: `repeat(${dims.rows}, ${CELL_PX}px)`,
                    }}
                  >
                    {demoState.grid.flat().map((cell, index) => (
                      <span key={index} className={`hero-cell${cell ? " alive" : ""}`} />
                    ))}
                  </div>
                ) : null}
              </div>

              <div className="hero-screen-caption">
                <span>Abyssal Bloom</span>
                <span>Rite III: Shedding</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
