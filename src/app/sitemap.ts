import type { MetadataRoute } from "next";

export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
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
  ];
}
