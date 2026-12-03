/** Eyebrow, heading and optional introduction at the top of a section. */
export function SectionHeading({
  id,
  eyebrow,
  title,
  intro,
  className = "",
}: {
  /** Give the section aria-labelledby={id}. */
  id: string;
  eyebrow: string;
  title: string;
  intro?: string;
  className?: string;
}) {
  return (
    <div className={`max-w-2xl ${className}`}>
      <p className="eyebrow text-timber">{eyebrow}</p>
      <h2
        id={id}
        className="mt-3 font-serif text-3xl font-semibold tracking-tight text-balance sm:text-4xl"
      >
        {title}
      </h2>
      {intro && (
        <p className="mt-4 text-lg leading-relaxed text-muted">{intro}</p>
      )}
    </div>
  );
}
