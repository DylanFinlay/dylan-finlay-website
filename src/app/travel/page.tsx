import WorldTravelMap from "@/components/travel/WorldTravelMap";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Travel | Dylan Finlay",
  description:
    "Interactive world map of the 27 countries Dylan Finlay has visited.",
};

export default function TravelPage() {
  return (
    <section className="container-custom">
      <WorldTravelMap />
    </section>
  );
}
