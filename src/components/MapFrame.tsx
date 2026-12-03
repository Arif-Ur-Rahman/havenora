"use client";

import { useEffect, useRef, useState } from "react";

/**
 * An embedded map that ignores the mouse wheel, touch and keyboard until the
 * visitor chooses to explore it, so scrolling the page past it never gets
 * caught by the map.
 */
export function MapFrame({ src, title }: { src: string; title: string }) {
  const [active, setActive] = useState(false);
  const frameRef = useRef<HTMLIFrameElement>(null);

  // The button disappears once pressed, so hand focus to the map itself.
  useEffect(() => {
    if (active) frameRef.current?.focus();
  }, [active]);

  return (
    <div className="relative aspect-[4/3] overflow-hidden rounded-2xl border border-line bg-sand">
      <iframe
        ref={frameRef}
        title={title}
        src={src}
        loading="lazy"
        inert={!active}
        className="absolute inset-0 size-full"
      />
      {!active && (
        <button
          type="button"
          onClick={() => setActive(true)}
          className="group absolute inset-0 flex items-center justify-center"
        >
          <span className="rounded-full bg-ink/85 px-4 py-2 text-sm font-medium text-white shadow-sm transition-colors group-hover:bg-ink">
            Explore the map
          </span>
        </button>
      )}
    </div>
  );
}
