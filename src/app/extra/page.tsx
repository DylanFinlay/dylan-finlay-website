import BibleVerseWidget from "@/components/extra/BibleVerseWidget";
import ExtraHeader from "@/components/extra/ExtraHeader";
import FavouritesSection from "@/components/extra/FavouritesSection";
import GamesSection from "@/components/extra/GamesSection";
import RandomPhotoWidget from "@/components/extra/RandomPhotoWidget";
import SpotifyWidget from "@/components/extra/SpotifyWidget";
import { getAllPhotos } from "@/lib/photography";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Extra",
  description:
    "Interactive maps, mini-games, blog posts, music, favourite albums, and random explorations on Dylan Finlay's personal website.",
  alternates: {
    canonical: "/extra",
  },
};

/**
 * The Extra hub page.
 *
 * Owns the page layout and vertical rhythm so the section components stay
 * pure (just their tile + content).
 *
 * Colour flow is intentional, mirroring the Portfolio page's temperature
 * contrast (cool tile with warm underline, and vice versa) so the sections
 * alternate cleanly as you scroll:
 *
 *   sand (Spotify) -> blue (More to Explore) -> orange (Random generators) -> blue (Favourites)
 *
 * Spotify leads in a hero row beside the header (mirroring the homepage's
 * text + visual composition) so "now playing" is the first thing seen.
 */
export default async function ExtraPage() {
  const photos = await getAllPhotos();

  return (
    <section className="container-custom">
      {/* Hero row: header + now-playing, side by side on laptop */}
      <div className="grid gap-5 md:grid-cols-[1fr_minmax(0,24rem)] items-start mb-5">
        <ExtraHeader />
        <SpotifyWidget />
      </div>

      {/* More to Explore: cool ocean blue */}
      <div className="mb-5">
        <GamesSection />
      </div>

      {/* Two interactive generators, paired symmetrically (warm sun orange) */}
      <div className="grid gap-5 md:grid-cols-2 mb-5">
        <RandomPhotoWidget photos={photos} />
        <BibleVerseWidget />
      </div>

      {/* Favourites: cool water bookend */}
      <FavouritesSection />
    </section>
  );
}
