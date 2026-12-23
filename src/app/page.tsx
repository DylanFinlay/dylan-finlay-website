import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";

export const metadata: Metadata = {
  alternates: {
    canonical: "/",
  },
};

export default function Home() {
  return (
    <section className="container-custom">
      {/* Hero Section */}
      <div className="flex flex-col md:flex-row items-center gap-8 md:gap-12 mb-16">
        {/* Spinning Logo */}
        <div className="shrink-0">
          <div className="animate-spin-slow">
            <Image
              src="/assets/icons/Blue_DF_Trans.png"
              alt="Dylan Finlay Logo"
              width={200}
              height={200}
              className="object-contain"
              priority
            />
          </div>
        </div>

        {/* Hero Text */}
        <div className="flex-1">
          <h1 className="mb-6">Hey, I&apos;m Dylan Finlay.</h1>
          <p className="mb-4 text-lg leading-relaxed">
            Welcome to my personal website. I&apos;m a 4th Year Mechatronics
            Engineering student at the University of Waterloo, passionate about
            software development, robotics, photography, and travel.
          </p>
          <p className="text-lg leading-relaxed">
            Explore my work, thoughts, and creative projects below.
          </p>
        </div>

        {/* Headshot */}
        <div className="shrink-0 hidden lg:block">
          <Image
            src="/assets/home/2025HeadShot.JPG"
            alt="Dylan Finlay"
            width={220}
            height={220}
            className="rounded-full object-cover shadow-lg w-[220px] h-[220px]"
          />
        </div>
      </div>

      {/* Navigation Cards */}
      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
        <Link
          href="/portfolio"
          className="tile-light-blue-clickable group block"
        >
          <h2 className="mb-2 text-2xl group-hover:text-blue-600">Portfolio</h2>
          <p>My professional experience, projects, and skills.</p>
        </Link>

        <Link
          href="/photography"
          className="tile-light-blue-clickable group block"
        >
          <h2 className="mb-2 text-2xl group-hover:text-blue-600">
            Photography
          </h2>
          <p>Photo albums from my adventures and travels.</p>
        </Link>

        <Link href="/travel" className="tile-light-blue-clickable group block">
          <h2 className="mb-2 text-2xl group-hover:text-blue-600">Travel</h2>
          <p>Interactive world map of every country I&apos;ve visited.</p>
        </Link>

        <Link href="/extra" className="tile-light-blue-clickable group block">
          <h2 className="mb-2 text-2xl group-hover:text-blue-600">Extra</h2>
          <p>Fun widgets, blog posts, games, and random explorations.</p>
        </Link>
      </div>
    </section>
  );
}
