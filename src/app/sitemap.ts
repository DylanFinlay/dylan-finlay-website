import { getExtraGames } from "@/lib/extra";
import { getAllPosts } from "@/lib/mdx";
import { getAlbums } from "@/lib/photography";
import { SITE_URL } from "@/lib/site";
import type { MetadataRoute } from "next";

interface BlogPostEntry {
  slug: string;
  date?: string;
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();

  const staticRoutes: MetadataRoute.Sitemap = [
    {
      url: SITE_URL,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 1.0,
    },
    {
      url: `${SITE_URL}/portfolio`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.95,
    },
    {
      url: `${SITE_URL}/travel`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.85,
    },
    {
      url: `${SITE_URL}/photography`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.85,
    },
    {
      url: `${SITE_URL}/extra`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.8,
    },
    {
      url: `${SITE_URL}/blog`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.75,
    },
  ];

  const albums = await getAlbums();
  const albumRoutes: MetadataRoute.Sitemap = albums.map((album) => ({
    url: `${SITE_URL}/photography/${album.slug}`,
    lastModified: now,
    changeFrequency: "yearly",
    priority: 0.65,
  }));

  const extraRoutes: MetadataRoute.Sitemap = getExtraGames()
    .filter((item) => Boolean(item.component) && !item.noIndex)
    .map((item) => ({
      url: `${SITE_URL}/extra/${item.slug}`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.75,
    }));

  const posts = getAllPosts("blog") as BlogPostEntry[];
  const blogRoutes: MetadataRoute.Sitemap = posts.map((post) => {
    const parsedDate = post.date ? new Date(post.date) : now;
    const lastModified = Number.isNaN(parsedDate.getTime()) ? now : parsedDate;
    return {
      url: `${SITE_URL}/blog/${post.slug}`,
      lastModified,
      changeFrequency: "yearly",
      priority: 0.65,
    };
  });

  return [...staticRoutes, ...extraRoutes, ...albumRoutes, ...blogRoutes];
}
