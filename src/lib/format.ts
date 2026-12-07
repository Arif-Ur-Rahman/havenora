const listFormat = new Intl.ListFormat("en-AU", {
  style: "long",
  type: "conjunction",
});

/** Joins names into a sentence list: "MadeComfy, Airbnb, Vrbo and Booking.com". */
export function formatList(items: string[]) {
  return listFormat.format(items);
}

/** Link that opens a WhatsApp chat: "+61 400 000 000" becomes https://wa.me/61400000000. */
export function whatsappUrl(number: string) {
  return `https://wa.me/${number.replace(/\D/g, "")}`;
}
