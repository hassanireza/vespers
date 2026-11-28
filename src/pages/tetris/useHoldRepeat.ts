import { useCallback, useEffect, useRef } from "react";
import type { PointerEvent } from "react";

/** Fires once on press, then repeats while held. Used by the on-screen arrows. */
export function useHoldRepeat(action: () => void, delay = 230, every = 75) {
  const timer = useRef<number | null>(null);
  const actionRef = useRef(action);
  useEffect(() => {
    actionRef.current = action;
  }, [action]);

  const stop = useCallback(() => {
    if (timer.current !== null) {
      window.clearTimeout(timer.current);
      window.clearInterval(timer.current);
      timer.current = null;
    }
  }, []);

  const start = useCallback(
    (event: PointerEvent<HTMLButtonElement>) => {
      event.preventDefault();
      stop();
      actionRef.current();
      timer.current = window.setTimeout(() => {
        timer.current = window.setInterval(() => actionRef.current(), every);
      }, delay);
    },
    [delay, every, stop],
  );

  useEffect(() => stop, [stop]);

  return { onPointerDown: start, onPointerUp: stop, onPointerLeave: stop, onPointerCancel: stop, onContextMenu: (e: { preventDefault: () => void }) => e.preventDefault() };
}
