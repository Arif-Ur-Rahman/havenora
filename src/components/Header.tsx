import { SiteNav } from "./SiteNav";
import { Wordmark } from "./Wordmark";

export function Header() {
  return (
    <header className="sticky top-0 z-40 border-b border-line/80 bg-canvas/90 backdrop-blur">
      <div className="page-container flex h-16 items-center justify-between">
        <Wordmark />
        <SiteNav />
      </div>
    </header>
  );
}
