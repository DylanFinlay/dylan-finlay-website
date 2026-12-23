import AOSInit from "@/components/AOSInit";
import Footer from "@/components/Footer";
import Navbar from "@/components/Navbar";
import {
  SITE_DESCRIPTION,
  SITE_NAME,
  SITE_OG_IMAGE,
  SITE_TITLE,
  SITE_URL,
  SOCIAL_LINKS,
} from "@/lib/site";
import type { Metadata } from "next";
import "../styles/custom/blog.css";
import "../styles/custom/extra.css";
import "../styles/custom/navbar.css";
import "../styles/custom/portfolio.css";
import "../styles/globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: SITE_TITLE,
    template: `%s | ${SITE_NAME}`,
  },
  description: SITE_DESCRIPTION,
  keywords: [
    "Dylan Finlay",
    "University of Waterloo",
    "Mechatronics Engineering",
    "Software Developer",
    "Robotics",
    "Engineering Portfolio",
    "Photography",
    "Travel",
  ],
  authors: [{ name: SITE_NAME, url: SITE_URL }],
  creator: SITE_NAME,
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    locale: "en_CA",
    url: SITE_URL,
    siteName: SITE_NAME,
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: [
      {
        url: SITE_OG_IMAGE,
        alt: "Dylan Finlay",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: [SITE_OG_IMAGE],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
};

const structuredData = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Person",
      "@id": `${SITE_URL}/#person`,
      name: SITE_NAME,
      url: SITE_URL,
      image: `${SITE_URL}${SITE_OG_IMAGE}`,
      jobTitle: "Mechatronics Engineering Student & Software Developer",
      description: SITE_DESCRIPTION,
      alumniOf: {
        "@type": "CollegeOrUniversity",
        name: "University of Waterloo",
      },
      sameAs: [SOCIAL_LINKS.linkedin, SOCIAL_LINKS.github],
      knowsAbout: [
        "Mechatronics Engineering",
        "Software Development",
        "Robotics",
        "Python",
        "C++",
        "TypeScript",
        "Photography",
      ],
    },
    {
      "@type": "WebSite",
      "@id": `${SITE_URL}/#website`,
      url: SITE_URL,
      name: SITE_NAME,
      description: SITE_DESCRIPTION,
      publisher: {
        "@id": `${SITE_URL}/#person`,
      },
    },
  ],
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-white text-slate-800">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
        />
        <AOSInit />

        {/* Floating bubbles - only visible in side margins on large screens */}
        <div className="bubble-container">
          <div className="bubble bubble-1"></div>
          <div className="bubble bubble-2"></div>
          <div className="bubble bubble-3"></div>
          <div className="bubble bubble-4"></div>
          <div className="bubble bubble-5"></div>
          <div className="bubble bubble-6"></div>
        </div>

        <Navbar />
        <main className="section-spacing">{children}</main>
        <Footer />
      </body>
    </html>
  );
}
