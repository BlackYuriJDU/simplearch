import type { MetadataRoute } from "next";
import { derivePackagePages } from "@/lib/packagePages";

export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  const packagePages = derivePackagePages().map((entry) => ({
    url: `https://simplearch.live/packages/${entry.slug}/`,
    changeFrequency: "monthly" as const,
    priority: 0.6,
  }));
  return [
    {
      url: "https://simplearch.live/",
      changeFrequency: "weekly",
      priority: 1,
    },
    {
      url: "https://simplearch.live/guides/simplearch-guide/",
      changeFrequency: "monthly",
      priority: 0.8,
    },
    ...packagePages,
  ];
}
