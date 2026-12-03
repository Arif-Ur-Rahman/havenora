/** Title block at the top of every page except Home. */
export function PageHeader({
  eyebrow,
  title,
  intro,
}: {
  eyebrow: string;
  title: string;
  intro?: string;
}) {
  return (
    <div className="page-container pt-14 pb-10 sm:pt-20 sm:pb-14">
      <p className="eyebrow text-timber">{eyebrow}</p>
      <h1 className="mt-3 max-w-3xl font-serif text-4xl font-semibold tracking-tight text-balance sm:text-5xl">
        {title}
      </h1>
      {intro && (
        <p className="mt-5 max-w-2xl text-lg leading-relaxed text-muted">
          {intro}
        </p>
      )}
    </div>
  );
}
