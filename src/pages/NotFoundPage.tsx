import type { ReactElement } from "react";
import { Link } from "react-router-dom";
import { useDocumentTitle } from "../hooks/useDocumentTitle";

export function NotFoundPage(): ReactElement {
  useDocumentTitle("Not found | Vespers");
  return (
    <section className="container not-found">
      <span className="not-found-code">404</span>
      <h1>This realm does not exist yet.</h1>
      <Link to="/" className="primary-btn">
        Return Home
      </Link>
    </section>
  );
}
