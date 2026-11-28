import { Link } from "react-router-dom";
import type { ReactElement, ReactNode } from "react";
import { useDocumentTitle } from "../../hooks/useDocumentTitle";
import "./GamePageHeader.css";

interface GamePageHeaderProps {
  title: string;
  category: string;
  children?: ReactNode;
}

export function GamePageHeader({ title, category, children }: GamePageHeaderProps): ReactElement {
  useDocumentTitle(`${title} | Vespers`);

  return (
    <header className="game-page-header container">
      <Link to="/#games" className="back-link" aria-label="Back to Library">
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
        </svg>
        <span className="back-label">Back to Library</span>
      </Link>

      <div className="game-page-title">
        <span className="game-page-category">{category.toUpperCase()}</span>
        <h1>{title}</h1>
      </div>

      {children}
    </header>
  );
}
