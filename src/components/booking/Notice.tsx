/** A boxed message: something went wrong, or something the guest should know. */
export function Notice({
  tone = "info",
  title,
  children,
  className = "",
}: {
  tone?: "info" | "error" | "success";
  title?: string;
  children: React.ReactNode;
  className?: string;
}) {
  const tones = {
    info: "border-line bg-sand",
    error: "border-timber/40 bg-timber/5",
    success: "border-sage/50 bg-sage/10",
  };
  return (
    <div
      // Errors are announced at once; other notices wait their turn.
      role={tone === "error" ? "alert" : "status"}
      className={`rounded-2xl border px-5 py-4 text-sm leading-relaxed ${tones[tone]} ${className}`}
    >
      {title && <p className="font-semibold">{title}</p>}
      <div className={title ? "mt-1 text-ink/85" : "text-ink/85"}>
        {children}
      </div>
    </div>
  );
}

/** Shown while a part of the page waits for the booking system. */
export function Loading({ label }: { label: string }) {
  return (
    <p role="status" className="flex items-center gap-3 text-muted">
      <span
        aria-hidden="true"
        className="size-4 animate-spin rounded-full border-2 border-line border-t-timber motion-reduce:animate-none"
      />
      {label}
    </p>
  );
}
