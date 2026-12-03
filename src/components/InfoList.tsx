export interface InfoItem {
  term: string;
  detail: string;
  /** Shown in italics: the detail is a placeholder until the owner sends it. */
  pending?: boolean;
}

/** Short facts in a grid, each with a label and a sentence or two. */
export function InfoList({ items }: { items: InfoItem[] }) {
  return (
    <dl className="grid gap-x-10 gap-y-6 sm:grid-cols-3">
      {items.map((item) => (
        <div key={item.term} className="border-t border-line pt-5">
          <dt className="font-medium">{item.term}</dt>
          <dd
            className={`mt-2 leading-relaxed text-muted ${item.pending ? "italic" : ""}`}
          >
            {item.detail}
          </dd>
        </div>
      ))}
    </dl>
  );
}
