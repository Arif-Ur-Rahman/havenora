import { formatMoney, plural } from "@/lib/booking/dates";
import type { PriceBreakdown } from "@/lib/booking/types";

/** The lines that add up to a stay's total. */
export function PriceSummary({
  price,
  totalLabel = "Total",
}: {
  price: PriceBreakdown;
  totalLabel?: string;
}) {
  const { currency, nightly_rates: nights } = price;
  const money = (cents: number) => formatMoney(cents, currency);
  const sameRate = nights.every((night) => night.rate === nights[0]?.rate);

  return (
    <dl className="space-y-2.5 text-sm">
      <Row
        term={
          sameRate && nights.length > 0
            ? `${money(nights[0].rate)} × ${plural(nights.length, "night")}`
            : plural(nights.length, "night")
        }
        detail={money(price.nightly_total)}
      />
      {price.discount > 0 && (
        <Row
          term={price.discount_label ?? "Discount"}
          detail={`−${money(price.discount)}`}
          className="text-sage-dark"
        />
      )}
      {price.cleaning_fee > 0 && (
        <Row term="Cleaning fee" detail={money(price.cleaning_fee)} />
      )}
      <div className="flex justify-between gap-4 border-t border-line pt-3 text-base font-semibold">
        <dt>
          {totalLabel}{" "}
          <span className="text-sm font-normal text-muted">({currency})</span>
        </dt>
        <dd className="tabular-nums">{money(price.total)}</dd>
      </div>
    </dl>
  );
}

function Row({
  term,
  detail,
  className = "",
}: {
  term: string;
  detail: string;
  className?: string;
}) {
  return (
    <div className={`flex justify-between gap-4 ${className}`}>
      <dt>{term}</dt>
      <dd className="tabular-nums">{detail}</dd>
    </div>
  );
}
