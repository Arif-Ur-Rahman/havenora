const listFormat = new Intl.ListFormat("en-AU", {
  style: "long",
  type: "conjunction",
});

/** Joins names into a sentence list: "MadeComfy, Airbnb, Vrbo and Booking.com". */
export function formatList(items: string[]) {
  return listFormat.format(items);
}

/** Link that dials a phone number: "1800 526 133" becomes tel:1800526133. */
export function phoneUrl(number: string) {
  return `tel:${number.replace(/[^\d+]/g, "")}`;
}

/** A web address without its scheme, for display: "www.example.com.au". */
export function displayUrl(url: string) {
  return url.replace(/^https?:\/\//, "").replace(/\/$/, "");
}

/** Link that opens a WhatsApp chat: "+61 400 000 000" becomes https://wa.me/61400000000. */
export function whatsappUrl(number: string) {
  return `https://wa.me/${number.replace(/\D/g, "")}`;
}
