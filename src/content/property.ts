import { photos } from "./photos";
import type { Property } from "./types";

// Each used in more than one place below.
const parking =
  "Parking for one car inside the garage, a drive-through, and plenty of free off-road parking.";
const sleepingSummary =
  "Up to 8 guests. The three bedrooms have spacious beds that sleep 6, two in each, and the queen sofa bed in the second living area sleeps 2 more if needed.";
// MadeComfy's standard times, from its listing for the home.
const checkIn = "3:00 pm";
const checkOut = "10:00 am";

/**
 * Every property detail the site shows. Change a fact here and every page
 * updates.
 *
 * Rules:
 * - Suburb only. The street address never goes in this file.
 * - No prices. They change by platform and date.
 * - `null` means the owner has not supplied it yet. All must be filled in
 *   before launch.
 *
 * Sources: the "Havenora" listing doc (facts, rooms, amenities) and the
 * project prospectus (booking platforms, nearby places).
 */
export const property: Property = {
  name: "Havenora",
  listingTitle: "Spacious 4-Bed Retreat with 2 Living Areas",
  tagline: "A spacious, single-level retreat in Melbourne's west",
  summary:
    "A brand-new, single-level home in Mambourin: three bedrooms, a fourth turned into a two-desk home office, two living areas and a private alfresco. Sleeps up to 8, with plenty of free parking.",
  description:
    "Step into a light-filled, single-level home where thoughtful design meets easy everyday living. Warm timber floors, stylish furnishings and generous open spaces make it feel inviting from the moment you arrive. Gather in the main lounge, retreat to the second living area for games and downtime, or step outside to the private alfresco. With ducted heating and cooling, a fully equipped kitchen and keyless self check-in, everything is in place for a relaxing stay with the comforts of home.",

  guests: 8,
  guestsNote: "6 in the bedrooms, plus a sofa bed for 2",
  sleepingSummary,
  // Real bedrooms. The fourth bedroom was turned into the home office, which
  // is why the platforms list the home as a 4-bed. Wherever the site gives
  // the bedroom count, it also mentions the office.
  bedrooms: 3,
  bedroomsNote:
    "plus a fourth turned into a home office with two desks and fast internet",
  bathrooms: 2,
  livingAreas: 2,
  parking,

  location: {
    suburb: "Mambourin",
    state: "VIC",
    postcode: "3024",
    region: "Melbourne's west",
    // The middle of the suburb, not the home. Never put the home's own
    // coordinates here: the map is public.
    mapCentre: { latitude: -37.9, longitude: 144.56 },
  },

  highlights: [
    {
      title: "Two living areas",
      text: "A main lounge with an 85-inch Smart TV, and a second lounge for games and downtime.",
    },
    {
      title: "Dual-desk home office",
      text: "The fourth bedroom, turned into a dedicated office with two desks and fast NBN internet.",
    },
    {
      title: "Private alfresco",
      text: "Covered outdoor dining, opening from the living room and the master bedroom.",
    },
    {
      title: "Fully equipped kitchen",
      text: "Gas cooktop, dishwasher and a capsule coffee machine.",
    },
    {
      title: "Comfortable all year",
      text: "Ducted heating and cooling throughout the home.",
    },
    {
      title: "Easy arrival",
      text: "Keyless self check-in, a garage and plenty of free off-road parking.",
    },
  ],

  sleeping: [
    { room: "Master bedroom", bed: "Queen bed", sleeps: 2 },
    { room: "Bedroom 2", bed: "Double bed", sleeps: 2 },
    { room: "Bedroom 3", bed: "Double bed", sleeps: 2 },
    { room: "Bedroom 4", bed: "Home office with two desks, no bed", sleeps: 0 },
    { room: "Second living area", bed: "Queen sofa bed", sleeps: 2 },
  ],
  sleepingNotes: [
    "Blackout blinds in the bedrooms",
    "Pillows, doonas and mattress protectors provided",
    "Hanging storage provided",
  ],

  rooms: [
    {
      id: "main-living",
      name: "Main living area",
      description:
        "The heart of the home: a spacious lounge with a large, comfortable sofa and an 85-inch Smart TV with streaming apps, open to the dining area and kitchen. Sliding doors lead straight out to the alfresco.",
      photos: [photos["living-01"], photos["living-02"], photos["living-03"]],
    },
    {
      id: "kitchen-dining",
      name: "Kitchen and dining",
      description:
        "A fully equipped kitchen with a gas cooktop, electric oven, dishwasher and a fridge with chilled water and ice. The dining table sits beside the sliding doors, ready for shared meals.",
      photos: [
        photos["kitchen-01"],
        photos["kitchen-02"],
        photos["kitchen-03"],
        photos["kitchen-04"],
      ],
    },
    {
      id: "second-living",
      name: "Second living area",
      description:
        "A separate lounge that doubles as a games and relaxation room, with a fold-out queen sofa bed for extra guests.",
      photos: [photos["living-04"], photos["living-05"]],
    },
    {
      id: "master-bedroom",
      name: "Master bedroom",
      description:
        "A queen bed, a walk-in wardrobe and a private ensuite, with its own door to the alfresco.",
      photos: [
        photos["bedroom-01"],
        photos["bedroom-02"],
        photos["bedroom-03"],
      ],
    },
    {
      id: "bedrooms",
      name: "Bedrooms 2 and 3",
      description:
        "Two calm bedrooms, each with a double bed, bedside tables and a built-in wardrobe.",
      photos: [
        photos["bedroom-04"],
        photos["bedroom-05"],
        photos["bedroom-06"],
        photos["bedroom-07"],
      ],
    },
    {
      id: "home-office",
      name: "Home office",
      description:
        "The fourth bedroom, turned into a dedicated home office with two desks, so two people can work side by side on fast NBN internet.",
      photos: [photos["workspace-01"], photos["workspace-02"]],
    },
    {
      id: "bathrooms-laundry",
      name: "Bathrooms and laundry",
      description:
        "Two bathrooms, including the master ensuite, with a separate bathtub and a separate toilet. The laundry has a washer, dryer and an extra bar fridge.",
      photos: [
        photos["bathroom-01"],
        photos["bathroom-02"],
        photos["bathroom-03"],
        photos["bathroom-04"],
      ],
    },
    {
      id: "outdoors-parking",
      name: "Outdoors and parking",
      description: `A covered alfresco with outdoor dining looks over a private lawn. ${parking}`,
      photos: [
        photos["outside-04"],
        photos["outside-03"],
        photos["outside-01"],
        photos["outside-06"],
      ],
    },
  ],

  amenities: [
    {
      id: "house",
      title: "The house",
      items: [
        "Brand-new, single-level home",
        "Two living areas",
        "Ducted heating and cooling throughout",
        "Whole-house water filtration",
        "Private covered alfresco with outdoor furniture",
        "Alfresco access from the living room and master bedroom",
        "Digital keyless entry and self check-in",
        "Single-car garage, a drive-through and plenty of free off-road parking",
        "External security cameras and video doorbell",
        "Carbon monoxide detector",
      ],
    },
    {
      id: "living",
      title: "Living",
      items: [
        "Main lounge with a large, comfortable sofa",
        "85-inch Smart TV with streaming apps",
        "Second living area for games and relaxation",
        "Fold-out queen sofa bed in the second living area",
        "Warm timber flooring",
      ],
    },
    {
      id: "kitchen",
      title: "Kitchen and dining",
      items: [
        "Gas cooktop, electric oven, microwave and rangehood",
        "Dishwasher",
        "Refrigerator with chilled water and ice dispenser",
        "Capsule-compatible coffee machine, kettle and toaster",
        "Cookware, crockery, glasses and kitchen utensils",
        "Dining area for shared meals",
      ],
    },
    {
      id: "bathroom-laundry",
      title: "Bathroom and laundry",
      items: [
        "Two bathrooms, including a master ensuite",
        "Separate bathtub",
        "Two hairdryers",
        "Washing machine and dryer",
        "Iron, ironing board and clothes drying rack",
        "Extra bar fridge in the laundry",
      ],
    },
    {
      id: "work",
      title: "Work and connectivity",
      items: [
        "Dedicated home office with two desks",
        "High-speed NBN internet",
        "Commercial-grade Wi-Fi, including outdoors",
        "Extra power boards for charging devices",
      ],
    },
    {
      id: "accessibility",
      title: "Accessibility",
      items: [
        "Step-free entrance with ramp access",
        "Single level with no internal stairs",
      ],
    },
  ],

  // Display order is the owner's choice. MadeComfy first is the suggested
  // default: it is the managed listing with a stated cancellation window.
  bookingPlatforms: [
    {
      id: "madecomfy",
      name: "MadeComfy",
      url: "https://book.madecomfy.com.au/properties/6a98b21c105c5-spacious-4-bed-retreat-with-2-living-areas/",
      benefit:
        "Free cancellation up to 48 hours before check-in (conditions apply)",
    },
    {
      id: "airbnb",
      name: "Airbnb",
      url: "https://www.airbnb.com.au/rooms/1801943090926587204",
      benefit: null,
    },
    {
      id: "vrbo",
      name: "Vrbo",
      url: "https://www.vrbo.com/20335653ha",
      benefit: null,
    },
    {
      id: "booking",
      name: "Booking.com",
      url: "https://www.booking.com/hotel/au/spacious-4-bedroom-retreat-2-living-areas.html",
      benefit: null,
    },
    {
      id: "belvilla",
      name: "Belvilla",
      url: "https://www.belvilla.com/100209806/",
      benefit: null,
    },
  ],

  // Avalon and the CBD come from the prospectus. The other times are
  // estimates: check them in Google Maps before launch.
  nearby: [
    {
      name: "Mambourin Marketplace",
      category: "shopping",
      travelTime: "A few minutes' drive",
    },
    {
      name: "Wyndham Vale station",
      category: "transport",
      travelTime: "About 10 minutes' drive",
    },
    {
      name: "Werribee Open Range Zoo",
      category: "attraction",
      travelTime: "About 20 minutes' drive",
    },
    {
      name: "Werribee Park Mansion",
      category: "attraction",
      travelTime: "About 20 minutes' drive",
    },
    {
      name: "Avalon Airport",
      category: "airport",
      travelTime: "Under 30 minutes' drive",
    },
    {
      name: "Melbourne CBD",
      category: "city",
      travelTime: "About 30–35 minutes by train from Wyndham Vale",
    },
  ],

  houseRules: {
    checkIn,
    checkOut,
    maxGuests: 8,
    // MadeComfy's listing doesn't call the home pet friendly, so its house
    // rules apply: pets only with approval, plus a $200 cleaning fee. If the
    // listing is later marked pet friendly, say so here instead.
    pets: "Only with approval, so please ask before you book. MadeComfy adds a $200 cleaning fee for stays with pets.",
    // The owner's answer. MadeComfy's listing bans smoking at all times, so
    // the owner still has to settle which rule applies.
    smoking: "Smoke-free inside the house. Smoking outdoors is fine.",
    parties: "Not allowed.",
    other: [],
  },

  // Drafted from the listing and the prospectus, with the owner's answers on
  // parking and guests.
  faqs: [
    {
      question: "Where is Havenora?",
      answer:
        "In Mambourin, VIC 3024, in Melbourne's west. We share the exact address with guests once they have booked.",
    },
    {
      question: "How does the home sleep 8?",
      answer: sleepingSummary,
    },
    {
      question: "How do I book?",
      answer:
        "Choose MadeComfy, Airbnb, Vrbo, Booking.com or Belvilla on our Book page. The platform you choose handles availability, prices and payment.",
    },
    {
      question: "Why are there no prices on this site?",
      answer:
        "Prices change by platform and by date, so each platform shows its current price when you check your dates.",
    },
    {
      question: "How does check-in work?",
      answer: `Check-in is from ${checkIn} and check-out is by ${checkOut}. Check-in is self-service with a digital keyless lock, and arrival instructions are shared after you book.`,
    },
    {
      question: "Is there parking?",
      answer: `Yes. ${parking}`,
    },
    {
      question: "Is there Wi-Fi?",
      answer:
        "Yes. High-speed NBN internet with commercial-grade Wi-Fi throughout the home, including outdoors.",
    },
    {
      question: "Can I work from the home?",
      answer:
        "Yes. The fourth bedroom is a dedicated home office with two desks, extra power boards and fast NBN internet.",
    },
    {
      question: "Is the home accessible?",
      answer:
        "The home is on a single level with no internal stairs, and the entrance is step-free with ramp access.",
    },
    {
      question: "What is the cancellation policy?",
      answer:
        "It depends on the platform you book with, so please check its policy before booking. MadeComfy offers free cancellation up to 48 hours before check-in (conditions apply).",
    },
  ],

  contact: {
    email: "bookhavenora@gmail.com",
    whatsapp: "+61 433 314 875",
    facebook: "https://www.facebook.com/profile.php?id=61596846232886",
    instagram: null,
    // Shown on the Contact page for now, at the owner's request. The phone
    // number is the one on MadeComfy's own website.
    manager: {
      name: "MadeComfy",
      phone: "1800 526 133",
      website: "https://www.madecomfy.com.au",
    },
  },

  // Added once the final reels are chosen and compressed into public/reels/.
  reels: [],
};
