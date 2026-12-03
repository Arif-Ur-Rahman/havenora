const listFormat = new Intl.ListFormat("en-AU", {
  style: "long",
  type: "conjunction",
});

/** Joins names into a sentence list: "MadeComfy, Airbnb, Vrbo and Booking.com". */
export function formatList(items: string[]) {
  return listFormat.format(items);
}
