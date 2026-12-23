import PortfolioAbout from "@/components/portfolio/About";
import PortfolioDesignTeam from "@/components/portfolio/DesignTeam";
import PortfolioExperience from "@/components/portfolio/Experience";
import PortfolioProjects from "@/components/portfolio/Projects";
import PortfolioSkills from "@/components/portfolio/Skills";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Portfolio",
  description:
    "Engineering portfolio of Dylan Finlay, Mechatronics Engineering student at the University of Waterloo: software internships at Solace, DLR, and Ford Pro, robotics design teams, and technical projects.",
  alternates: {
    canonical: "/portfolio",
  },
};

export default function PortfolioPage() {
  return (
    <div>
      <PortfolioAbout />
      <PortfolioExperience />
      <PortfolioProjects />
      <PortfolioDesignTeam />
      <PortfolioSkills />
    </div>
  );
}
