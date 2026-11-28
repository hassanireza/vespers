import type { ReactElement } from "react";
import { Routes, Route } from "react-router-dom";
import { Navbar } from "./components/layout/Navbar";
import { Footer } from "./components/layout/Footer";
import { ScrollManager } from "./components/layout/ScrollManager";
import { HomePage } from "./pages/HomePage";
import { NeonBlocksPage } from "./pages/NeonBlocksPage";
import { TicTacToePage } from "./pages/TicTacToePage";
import { NeuralGridPage } from "./pages/NeuralGridPage";
import { NotFoundPage } from "./pages/NotFoundPage";

export function App(): ReactElement {
  return (
    <div className="app-shell">
      <a href="#main-content" className="skip-link">
        Skip to content
      </a>

      <div className="ambient-gradient" aria-hidden="true" />
      <div className="noise-layer" aria-hidden="true" />
      <div className="vignette" aria-hidden="true" />

      <ScrollManager />
      <Navbar />

      <div id="main-content">
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/games/reliquary" element={<NeonBlocksPage />} />
          <Route path="/games/covenant" element={<TicTacToePage />} />
          <Route path="/games/abyssal-bloom" element={<NeuralGridPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </div>

      <Footer />
    </div>
  );
}
