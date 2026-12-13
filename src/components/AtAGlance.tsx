import { property } from "@/content/property";

/** Guests, bedrooms, bathrooms and living areas as four large figures. */
export function AtAGlance() {
  const facts = [
    { value: property.guests, label: "Guests", note: property.guestsNote },
    {
      value: property.bedrooms,
      label: "Bedrooms",
      note: property.bedroomsNote,
    },
    { value: property.bathrooms, label: "Bathrooms" },
    { value: property.livingAreas, label: "Living areas" },
  ];

  return (
    <dl className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
      {facts.map((fact) => (
        // flex-col-reverse shows the figure first while keeping <dt> before
        // <dd> in the markup.
        <div
          key={fact.label}
          className="flex flex-col-reverse justify-end rounded-2xl bg-sand px-5 py-5 sm:px-6"
        >
          <dt className="mt-1 text-sm font-medium">
            {fact.label}
            {fact.note && (
              <span className="block text-xs font-normal text-muted">
                {fact.note}
              </span>
            )}
          </dt>
          <dd className="font-serif text-4xl leading-none font-semibold text-timber sm:text-5xl">
            {fact.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
