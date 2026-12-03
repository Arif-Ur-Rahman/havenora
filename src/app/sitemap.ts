import type { MetadataRoute } from "next";

import { allPages } from "@/components/navigation";
import { gallery } from "@/content/photos";
import { absoluteUrl } from "@/lib/seo";

export default function sitemap(): MetadataRoute.Sitemap {
  return allPages.map((path) => ({
    url: absoluteUrl(path),
    // Lists every photo with the Gallery page, for image search.
    ...(path === "/gallery" && {
      images: gallery.map((photo) => absoluteUrl(photo.src.src)),
    }),
  }));
}
