import type { ComponentProps, ReactNode } from "react";

/** Small building blocks shared by the admin panels. */

export function Panel({
  title,
  intro,
  children,
}: {
  title: string;
  intro?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-line bg-white p-5 sm:p-7">
      <h2 className="font-serif text-2xl font-semibold tracking-tight">
        {title}
      </h2>
      {intro && (
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted">
          {intro}
        </p>
      )}
      <div className="mt-6">{children}</div>
    </section>
  );
}

export const inputClasses =
  "mt-1.5 block w-full rounded-xl border border-ink/20 bg-white px-3 py-2 text-base text-ink focus:border-timber disabled:bg-sand";

/** A labelled input. `hint` explains what the value means. */
export function Field({
  label,
  hint,
  className = "",
  ...input
}: {
  label: string;
  hint?: string;
} & ComponentProps<"input">) {
  return (
    <label className={`block text-sm font-medium ${className}`}>
      {label}
      <input {...input} className={inputClasses} />
      {hint && (
        <span className="mt-1 block text-xs font-normal text-muted">
          {hint}
        </span>
      )}
    </label>
  );
}

const buttons = {
  primary: "bg-timber text-white hover:bg-timber-dark",
  secondary: "border border-ink/20 text-ink hover:border-ink/40 hover:bg-sand",
  danger: "border border-timber/50 text-timber hover:bg-timber/5",
};

export function Button({
  variant = "secondary",
  className = "",
  ...button
}: { variant?: keyof typeof buttons } & ComponentProps<"button">) {
  return (
    <button
      type="button"
      {...button}
      className={`inline-flex items-center justify-center rounded-full px-4 py-2 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${buttons[variant]} ${className}`}
    />
  );
}

const badges = {
  green: "bg-sage/15 text-sage-dark",
  amber: "bg-amber-100 text-amber-900",
  red: "bg-timber/10 text-timber-dark",
  grey: "bg-sand text-muted",
};

export function Badge({
  tone,
  children,
}: {
  tone: keyof typeof badges;
  children: ReactNode;
}) {
  return (
    <span
      className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${badges[tone]}`}
    >
      {children}
    </span>
  );
}

/** Dollars typed by the owner to cents, or null if it is not an amount. */
export function toCents(dollars: string): number | null {
  const value = dollars.trim().replace(/^\$/, "").replaceAll(",", "");
  if (!/^\d+(\.\d{1,2})?$/.test(value)) return null;
  return Math.round(Number(value) * 100);
}

/** Cents to the plain dollar figure shown in an input: 28000 becomes "280". */
export function toDollars(cents: number | null): string {
  if (cents === null) return "";
  return cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2);
}
