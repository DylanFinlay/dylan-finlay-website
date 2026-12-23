import WorldTravelMap from "@/components/travel/WorldTravelMap";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Travel Map",
  description:
    "Interactive world map of the 27 countries Dylan Finlay has visited across North America, the Caribbean, Europe, and Africa.",
  alternates: {
    canonical: "/travel",
  },
};

export default function TravelPage() {
  return (
    <section className="container-custom">
      <WorldTravelMap />
    </section>
  );
}
