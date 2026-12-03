import type { MetadataRoute } from "next";

import { absoluteUrl, allowIndexing } from "@/lib/seo";

export default function robots(): MetadataRoute.Robots {
  // Before launch, keep every crawler out (see allowIndexing).
  if (!allowIndexing) {
    return { rules: { userAgent: "*", disallow: "/" } };
  }

  return {
    rules: { userAgent: "*", allow: "/" },
    sitemap: absoluteUrl("/sitemap.xml"),
  };
}
