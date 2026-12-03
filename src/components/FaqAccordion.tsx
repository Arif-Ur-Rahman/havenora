import type { Faq } from "@/content/types";

/**
 * Questions that open to show their answers. Built on <details>, so it works
 * with the keyboard and screen readers without any script, and the browser's
 * find-in-page opens the answer that matches.
 */
export function FaqAccordion({ faqs }: { faqs: Faq[] }) {
  return (
    <div className="divide-y divide-line border-y border-line">
      {faqs.map((faq) => (
        <details key={faq.question} className="group">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-5 text-lg font-medium transition-colors hover:text-timber [&::-webkit-details-marker]:hidden">
            {faq.question}
            <svg
              aria-hidden="true"
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              className="size-5 shrink-0 text-timber transition-transform group-open:rotate-45 motion-reduce:transition-none"
            >
              <path d="M10 4v12M4 10h12" />
            </svg>
          </summary>
          <p className="max-w-3xl pr-10 pb-6 leading-relaxed text-muted">
            {faq.answer}
          </p>
        </details>
      ))}
    </div>
  );
}
