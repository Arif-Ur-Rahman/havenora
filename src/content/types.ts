import type { StaticImageData } from "next/image";

/**
 * Types for the site content. The content itself lives in property.ts and
 * photos.ts.
 *
 * Owner-supplied details that have not arrived yet are `null`. Pages hide or
 * replace anything that is still `null`, and every `null` must be filled in
 * before launch.
 */

/** Gallery areas, in the order the gallery filter shows them. */
export type PhotoArea =
  "outside" | "living" | "kitchen" | "bedroom" | "bathroom" | "workspace";

export interface Photo {
  src: StaticImageData;
  area: PhotoArea;
  /** Describes what the photo shows. Never mention the street or number. */
  alt: string;
  /** Shown in the photo preview on the Home page. */
  featured?: boolean;
}

export interface Location {
  suburb: string;
  state: string;
  postcode: string;
  /** Wider area, for copy such as "in Melbourne's west". */
  region: string;
  /**
   * Where the Location page map is centred: the middle of the suburb, rounded
   * to two decimal places. Never the home's own position.
   */
  mapCentre: { latitude: number; longitude: number };
}

export interface Highlight {
  title: string;
  text: string;
}

export interface SleepingSpace {
  room: string;
  /** For example "Queen bed". */
  bed: string;
  sleeps: number;
}

export interface Room {
  id: string;
  name: string;
  description: string;
  /** Photos shown with this room on The Home page, best first. */
  photos: Photo[];
}

export type AmenityGroupId =
  | "house"
  | "living"
  | "kitchen"
  | "bathroom-laundry"
  | "work"
  | "accessibility";

export interface AmenityGroup {
  id: AmenityGroupId;
  title: string;
  items: string[];
}

export type BookingPlatformId =
  "madecomfy" | "airbnb" | "vrbo" | "booking" | "belvilla";

export interface BookingPlatform {
  id: BookingPlatformId;
  name: string;
  /**
   * Plain listing address with no dates, guests or session codes, so it never
   * opens on an old search.
   */
  url: string | null;
  /** Anything that sets this platform apart, such as its cancellation terms. */
  benefit: string | null;
}

export type NearbyCategory =
  "shopping" | "attraction" | "transport" | "airport" | "city";

export interface NearbyPlace {
  name: string;
  category: NearbyCategory;
  /** For example "About 15 minutes' drive". */
  travelTime: string;
}

export interface HouseRules {
  /** For example "3:00 pm". */
  checkIn: string | null;
  checkOut: string | null;
  maxGuests: number;
  pets: string | null;
  smoking: string | null;
  parties: string | null;
  /** Any further rules from the owner, one per item. */
  other: string[];
}

export interface Faq {
  question: string;
  answer: string;
}

/** The company that manages the home for the owner. */
export interface PropertyManager {
  name: string;
  /** As the company writes it, for example "1800 526 133". */
  phone: string;
  /** Full address, for example "https://www.example.com.au". */
  website: string;
}

export interface Contact {
  email: string | null;
  /** WhatsApp number in international form, for example "+61 400 000 000". */
  whatsapp: string | null;
  facebook: string | null;
  instagram: string | null;
  /** Shown on the Contact page alongside the owner's own details. */
  manager: PropertyManager | null;
}

export interface Reel {
  title: string;
  /** Path under public/, for example "/reels/tour.mp4". H.264 MP4. */
  video: string;
  /** Still image shown before the reel plays. */
  poster: string;
  /** Duration in seconds. */
  duration: number;
}

export interface Property {
  name: string;
  /** Listing title used on the booking platforms. */
  listingTitle: string;
  tagline: string;
  /** One or two sentences for the Home page and search results. */
  summary: string;
  /** Longer introduction for The Home page. */
  description: string;
  guests: number;
  /** Shown under the guest count, for example "6 in the bedrooms". */
  guestsNote: string | null;
  /** How the beds add up to the guest count, in a sentence or two. */
  sleepingSummary: string;
  bedrooms: number;
  /** Shown under the bedroom count, for example "plus a home office". */
  bedroomsNote: string | null;
  bathrooms: number;
  livingAreas: number;
  /** Where guests can park, in a sentence. */
  parking: string;
  location: Location;
  highlights: Highlight[];
  sleeping: SleepingSpace[];
  /** Notes that apply to every bedroom, such as linen and blinds. */
  sleepingNotes: string[];
  rooms: Room[];
  amenities: AmenityGroup[];
  /** In display order: the first platform is shown first. */
  bookingPlatforms: BookingPlatform[];
  nearby: NearbyPlace[];
  houseRules: HouseRules;
  faqs: Faq[];
  contact: Contact;
  reels: Reel[];
}
