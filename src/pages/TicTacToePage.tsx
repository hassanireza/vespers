import type { ReactElement } from "react";
import { useEffect, useMemo, useState } from "react";
import { GamePageHeader } from "../components/games/GamePageHeader";
import { Mark } from "../components/games/Marks";
import { TicTacToeEngine, type Difficulty, type TicTacToeState } from "../engine/TicTacToeEngine";
import "../components/games/Marks.css";
import "./TicTacToePage.css";

const DIFFICULTIES: { value: Difficulty; label: string }[] = [
  { value: "easy", label: "Easy" },
  { value: "normal", label: "Normal" },
  { value: "impossible", label: "Impossible" },
];

export function TicTacToePage(): ReactElement {
  const engine = useMemo(() => new TicTacToeEngine(), []);
  const [state, setState] = useState<TicTacToeState>(() => engine.getState());

  useEffect(() => {
    const unsubscribe = engine.subscribe(setState);
    engine.start();
    return () => {
      unsubscribe();
      engine.destroy();
    };
  }, [engine]);

  const statusText = (() => {
    if (state.winner === "draw") return "A held pact. Tie game.";
    if (state.winner === state.human) return "You win.";
    if (state.winner === state.ai) return "The engine wins.";
    return state.turn === state.human ? "Your turn" : "Thinking…";
  })();

  return (
    <>
      <GamePageHeader title="Covenant" category="Rite II: Communion" />

      <section className="game-layout container ttt-layout">
        <div className="ttt-stage">
          <div className="ttt-legend" aria-label="You play O. The engine plays X.">
            <span>
              <Mark mark="O" /> You
            </span>
            <span>
              <Mark mark="X" /> Engine
            </span>
          </div>

          <div className={`ttt-status${state.winner ? " ttt-status-final" : ""}`} role="status" aria-live="polite">
            {statusText}
          </div>

          <div className="ttt-board" role="group" aria-label="Tic tac toe board">
            {state.board.map((cell, index) => {
              const isWinning = state.winningLine?.includes(index) ?? false;
              const playable = !cell && !state.winner && state.turn === state.human;
              return (
                <button
                  key={index}
                  type="button"
                  className={`ttt-cell${isWinning ? " ttt-winning" : ""}`}
                  onClick={() => engine.playHumanMove(index)}
                  disabled={!playable}
                  aria-label={`Row ${Math.floor(index / 3) + 1}, column ${(index % 3) + 1}, ${cell ? (cell === state.human ? "your O" : "engine X") : "empty"}`}
                >
                  {cell ? <Mark mark={cell} className="is-drawn" /> : <Mark mark={state.human} className="ttt-ghost" />}
                </button>
              );
            })}
          </div>

          <div className="panel-buttons ttt-buttons">
            <button type="button" className="primary-btn" onClick={() => engine.reset()}>
              New Game
            </button>
          </div>
        </div>

        <aside className="ttt-panel">
          <div className="stat-card">
            <span className="stat-label">Scoreboard</span>
            <div className="scoreboard">
              <div>
                <strong>{state.wins}</strong>
                <small>Wins</small>
              </div>
              <div>
                <strong>{state.draws}</strong>
                <small>Draws</small>
              </div>
              <div>
                <strong>{state.losses}</strong>
                <small>Losses</small>
              </div>
            </div>
          </div>

          <div className="stat-card">
            <span className="stat-label">Difficulty</span>
            <div className="difficulty-group" role="radiogroup" aria-label="Difficulty">
              {DIFFICULTIES.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  role="radio"
                  aria-checked={state.difficulty === option.value}
                  className={`difficulty-btn${state.difficulty === option.value ? " difficulty-active" : ""}`}
                  onClick={() => engine.setDifficulty(option.value)}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>

          <div className="keybind-help">
            <h4>How it works</h4>
            <p>
              You play as O, the engine plays as X using a minimax search. On Impossible it always plays optimally and can never be beaten, only tied.
            </p>
          </div>
        </aside>
      </section>
    </>
  );
}
