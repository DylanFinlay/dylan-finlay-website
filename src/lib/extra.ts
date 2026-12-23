import type { ComponentType } from "react";

/**
 * A game or interactive experiment surfaced on the Extra page.
 *
 * - `component` is optional: when present, `/extra/{slug}` dynamically
 *   imports and renders it. When absent, the route shows a tasteful
 *   "coming soon" placeholder. This lets you register a game card before
 *   the game itself is built.
 *
 * To add a real game:
 *   1. Create the component under src/components/extra/games/<Name>.tsx
 *   2. Add an entry below with `component: () => import(...)` as its default.
 * The dynamic route is already wired — no routing changes needed.
 */
export type ExtraGameIcon = "gamepad" | "map" | "book" | "tag";

export interface ExtraGame {
  slug: string;
  title: string;
  description: string;
  /** Icon rendered on the Extra hub card (defaults to "gamepad"). */
  icon?: ExtraGameIcon;
  /** Optional custom route if the item opens its own top-level page (e.g. "/blog"). */
  href?: string;
  /** Optional flag to exclude personal/protected tools from search engine indexing. */
  noIndex?: boolean;
  /** Optional dynamic import of the game component for /extra/[slug] routes. */
  component?: () => Promise<{ default: ComponentType }>;
}

export const GAMES: ExtraGame[] = [
  {
    slug: "europe-travel",
    title: "Europe & Morocco Travel Map",
    description:
      "Interactive map of my 4-month Stuttgart term: 35 destinations, 16 countries, weekend Eurail adventures, and a Morocco finale.",
    icon: "map",
    component: () => import("@/components/extra/games/EuropeTravelMap"),
  },
  {
    slug: "dino-runner",
    title: "Dino Runner",
    description: "Jump over obstacles and see how far you can go!",
    icon: "gamepad",
    component: () => import("@/components/extra/games/DinoRunner"),
  },
  {
    slug: "price-compare",
    title: "Canadian Price Compare",
    description:
      "Password-protected CAD price checker across Amazon, Best Buy, Staples, Walmart, Canadian Tire, Home Depot, and Home Hardware.",
    icon: "tag",
    noIndex: true,
    component: () => import("@/components/extra/games/PriceCompare"),
  },
  {
    slug: "blog",
    href: "/blog",
    title: "Blog",
    description: "Thoughts on different stuff and other stuff.",
    icon: "book",
  },
];

export function getExtraGames(): ExtraGame[] {
  return GAMES;
}

export function getExtraGame(slug: string): ExtraGame | undefined {
  return GAMES.find((g) => g.slug === slug);
}
