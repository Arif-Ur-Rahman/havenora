/**
 * Class names for links styled as buttons. Use them on <Link>, <a> or
 * <button> so each keeps its own element.
 */
const base =
  "inline-flex items-center justify-center gap-2 rounded-full px-6 py-3 text-sm font-semibold transition-colors";

const variants = {
  /** Timber button for the main action, such as "Book your stay". */
  primary: "bg-timber text-white hover:bg-timber-dark",
  /** Outlined button for a second action on a light background. */
  secondary: "border border-ink/20 text-ink hover:border-ink/40 hover:bg-sand",
  /** Outlined button for a second action on a photo or dark background. */
  light: "border border-white/60 text-white hover:bg-white/10",
};

export function buttonClasses(
  variant: keyof typeof variants = "primary",
  className = "",
) {
  return `${base} ${variants[variant]} ${className}`.trim();
}
