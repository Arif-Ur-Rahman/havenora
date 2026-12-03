import type { Photo, PhotoArea } from "./types";

// Cleaned copies made by `pnpm photos` (see scripts/process-photos.mjs).
import outside01 from "@/assets/photos/outside-01.jpg";
import outside02 from "@/assets/photos/outside-02.jpg";
import outside03 from "@/assets/photos/outside-03.jpg";
import outside04 from "@/assets/photos/outside-04.jpg";
import outside05 from "@/assets/photos/outside-05.jpg";
import outside06 from "@/assets/photos/outside-06.jpg";
import living01 from "@/assets/photos/living-01.jpg";
import living02 from "@/assets/photos/living-02.jpg";
import living03 from "@/assets/photos/living-03.jpg";
import living04 from "@/assets/photos/living-04.jpg";
import living05 from "@/assets/photos/living-05.jpg";
import living06 from "@/assets/photos/living-06.jpg";
import kitchen01 from "@/assets/photos/kitchen-01.jpg";
import kitchen02 from "@/assets/photos/kitchen-02.jpg";
import kitchen03 from "@/assets/photos/kitchen-03.jpg";
import kitchen04 from "@/assets/photos/kitchen-04.jpg";
import bedroom01 from "@/assets/photos/bedroom-01.jpg";
import bedroom02 from "@/assets/photos/bedroom-02.jpg";
import bedroom03 from "@/assets/photos/bedroom-03.jpg";
import bedroom04 from "@/assets/photos/bedroom-04.jpg";
import bedroom05 from "@/assets/photos/bedroom-05.jpg";
import bedroom06 from "@/assets/photos/bedroom-06.jpg";
import bedroom07 from "@/assets/photos/bedroom-07.jpg";
import bathroom01 from "@/assets/photos/bathroom-01.jpg";
import bathroom02 from "@/assets/photos/bathroom-02.jpg";
import bathroom03 from "@/assets/photos/bathroom-03.jpg";
import bathroom04 from "@/assets/photos/bathroom-04.jpg";
import workspace01 from "@/assets/photos/workspace-01.jpg";
import workspace02 from "@/assets/photos/workspace-02.jpg";

/** Gallery filter buttons, in order. */
export const photoAreas: { id: PhotoArea; label: string }[] = [
  { id: "outside", label: "Outside" },
  { id: "living", label: "Living" },
  { id: "kitchen", label: "Kitchen & dining" },
  { id: "bedroom", label: "Bedrooms" },
  { id: "bathroom", label: "Bathrooms & laundry" },
  { id: "workspace", label: "Workspace" },
];

/**
 * Every photo, keyed by file name, in gallery order. Alt text describes the
 * room and never the street or house number.
 */
export const photos = {
  "outside-01": {
    src: outside01,
    area: "outside",
    alt: "Front of the single-level home with a timber-look garage door, lawn and driveway",
  },
  "outside-02": {
    src: outside02,
    area: "outside",
    alt: "Front entrance with a timber-look door, front lawn and garden path",
  },
  "outside-03": {
    src: outside03,
    area: "outside",
    alt: "Private back lawn beside the covered alfresco",
  },
  "outside-04": {
    src: outside04,
    area: "outside",
    alt: "Covered alfresco with an outdoor dining table, opening into the living area",
    featured: true,
  },
  "outside-05": {
    src: outside05,
    area: "outside",
    alt: "Side path leading to the back lawn",
  },
  "outside-06": {
    src: outside06,
    area: "outside",
    alt: "Single-car garage with a door into the house",
  },

  "living-01": {
    src: living01,
    area: "living",
    alt: "Main lounge with a large sofa and marble coffee table, opening onto the alfresco",
    featured: true,
  },
  "living-02": {
    src: living02,
    area: "living",
    alt: "Main lounge looking towards the kitchen and dining area",
  },
  "living-03": {
    src: living03,
    area: "living",
    alt: "Open-plan lounge and dining area with the 85-inch Smart TV",
  },
  "living-04": {
    src: living04,
    area: "living",
    alt: "Second living area with a sofa, shelving and a large front window",
    featured: true,
  },
  "living-05": {
    src: living05,
    area: "living",
    alt: "Second living area with a white sofa and round coffee table",
  },
  "living-06": {
    src: living06,
    area: "living",
    alt: "Hallway with timber flooring leading to the front door",
  },

  "kitchen-01": {
    src: kitchen01,
    area: "kitchen",
    alt: "Kitchen island bench overlooking the dining and lounge areas",
    featured: true,
  },
  "kitchen-02": {
    src: kitchen02,
    area: "kitchen",
    alt: "Kitchen with a gas cooktop, oven and rangehood",
  },
  "kitchen-03": {
    src: kitchen03,
    area: "kitchen",
    alt: "Dining table beside sliding doors that open to the alfresco",
  },
  "kitchen-04": {
    src: kitchen04,
    area: "kitchen",
    alt: "Dining area with an oval timber table, next to the lounge and kitchen",
  },

  "bedroom-01": {
    src: bedroom01,
    area: "bedroom",
    alt: "Master bedroom with a queen bed and a window to the back garden",
    featured: true,
  },
  "bedroom-02": {
    src: bedroom02,
    area: "bedroom",
    alt: "Master bedroom with a queen bed, bedside lamps and artwork",
  },
  "bedroom-03": {
    src: bedroom03,
    area: "bedroom",
    alt: "Walk-in wardrobe in the master bedroom",
  },
  "bedroom-04": {
    src: bedroom04,
    area: "bedroom",
    alt: "Bedroom with a double bed and mirrored built-in wardrobe",
  },
  "bedroom-05": {
    src: bedroom05,
    area: "bedroom",
    alt: "Bedroom with a double bed, bedside table and window",
  },
  "bedroom-06": {
    src: bedroom06,
    area: "bedroom",
    alt: "Bedroom with a double bed, tufted bedhead and mirrored wardrobe",
  },
  "bedroom-07": {
    src: bedroom07,
    area: "bedroom",
    alt: "Bedroom with a double bed and tufted grey bedhead",
  },

  "bathroom-01": {
    src: bathroom01,
    area: "bathroom",
    alt: "Bathroom with a double vanity and glass shower",
  },
  "bathroom-02": {
    src: bathroom02,
    area: "bathroom",
    alt: "Bathroom with a bathtub, shower and vanity",
  },
  "bathroom-03": {
    src: bathroom03,
    area: "bathroom",
    alt: "Separate toilet",
  },
  "bathroom-04": {
    src: bathroom04,
    area: "bathroom",
    alt: "Laundry with a sink, front-loading washer and bar fridge",
  },

  "workspace-01": {
    src: workspace01,
    area: "workspace",
    alt: "Home office with a dual desk and two office chairs",
    featured: true,
  },
  "workspace-02": {
    src: workspace02,
    area: "workspace",
    alt: "Home office with a dual desk, drawers and built-in wardrobe",
  },
} satisfies Record<string, Photo>;

/** All photos in gallery order. */
export const gallery: Photo[] = Object.values(photos);

/** The large photo at the top of the Home page. */
export const heroPhoto: Photo = photos["living-01"];

/** Photos for the Home page preview. The hero photo is left out there. */
export const featuredPhotos: Photo[] = gallery.filter(
  (photo) => photo.featured,
);
