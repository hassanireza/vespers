import { useEffect, useLayoutEffect, useRef } from "react";
import { useLocation, useNavigationType } from "react-router-dom";

const saved = new Map<string, number>();

function scrollInstant(top: number): void {
  window.scrollTo({ top, left: 0, behavior: "instant" });
}

/**
 * Router scroll handling for a single page app.
 * - A new page (link, button) starts at the top, so a game opens on its title and board.
 * - A hash link (/#games) scrolls to that section.
 * - Back / forward restores where the person was.
 */
export function ScrollManager(): null {
  const location = useLocation();
  const type = useNavigationType();
  const current = useRef(0);
  const previousKey = useRef(location.key);

  useEffect(() => {
    if ("scrollRestoration" in history) history.scrollRestoration = "manual";
    const onScroll = (): void => {
      current.current = window.scrollY;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useLayoutEffect(() => {
    saved.set(previousKey.current, current.current);
    previousKey.current = location.key;

    if (type === "POP") {
      scrollInstant(saved.get(location.key) ?? 0);
      return;
    }

    if (location.hash) {
      const id = decodeURIComponent(location.hash.slice(1));
      // Wait a frame so the target section has rendered.
      const frame = requestAnimationFrame(() => {
        const target = document.getElementById(id);
        if (target) target.scrollIntoView({ block: "start", behavior: "instant" });
        else scrollInstant(0);
      });
      return () => cancelAnimationFrame(frame);
    }

    scrollInstant(0);
  }, [location.key, location.hash, type]);

  return null;
}
