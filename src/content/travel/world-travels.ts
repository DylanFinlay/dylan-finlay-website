export type TravelRegion =
  | "North America & Caribbean"
  | "Europe"
  | "Africa";

export interface VisitedCountry {
  /** ISO 3166-1 numeric code (3 digits) matching world-atlas TopoJSON ids. */
  iso: string;
  name: string;
  flag: string;
  region: TravelRegion;
  /** [longitude, latitude] center point used when focusing the map on this country. */
  coords: [number, number];
  /** Suggested zoom level when focusing on this country from the list. */
  focusZoom: number;
  /** True for microstates that are too small for 110m polygons and get a map marker dot. */
  isMicrostate?: boolean;
}

export const TOTAL_WORLD_COUNTRIES = 195;

export const TRAVEL_REGIONS: TravelRegion[] = [
  "Europe",
  "North America & Caribbean",
  "Africa",
];

export const VISITED_COUNTRIES: VisitedCountry[] = [
  // North America & Caribbean (8)
  {
    iso: "044",
    name: "Bahamas",
    flag: "🇧🇸",
    region: "North America & Caribbean",
    coords: [-77.4, 24.7],
    focusZoom: 4.5,
  },
  {
    iso: "124",
    name: "Canada",
    flag: "🇨🇦",
    region: "North America & Caribbean",
    coords: [-98.0, 56.5],
    focusZoom: 1.9,
  },
  {
    iso: "188",
    name: "Costa Rica",
    flag: "🇨🇷",
    region: "North America & Caribbean",
    coords: [-84.0, 9.9],
    focusZoom: 4.5,
  },
  {
    iso: "192",
    name: "Cuba",
    flag: "🇨🇺",
    region: "North America & Caribbean",
    coords: [-79.5, 21.8],
    focusZoom: 4.2,
  },
  {
    iso: "214",
    name: "Dominican Republic",
    flag: "🇩🇴",
    region: "North America & Caribbean",
    coords: [-70.2, 18.9],
    focusZoom: 4.8,
  },
  {
    iso: "388",
    name: "Jamaica",
    flag: "🇯🇲",
    region: "North America & Caribbean",
    coords: [-77.3, 18.1],
    focusZoom: 5.0,
  },
  {
    iso: "484",
    name: "Mexico",
    flag: "🇲🇽",
    region: "North America & Caribbean",
    coords: [-102.5, 23.6],
    focusZoom: 2.8,
  },
  {
    iso: "840",
    name: "USA",
    flag: "🇺🇸",
    region: "North America & Caribbean",
    coords: [-98.5, 39.8],
    focusZoom: 2.2,
  },

  // Europe (18)
  {
    iso: "040",
    name: "Austria",
    flag: "🇦🇹",
    region: "Europe",
    coords: [14.1, 47.6],
    focusZoom: 4.8,
  },
  {
    iso: "056",
    name: "Belgium",
    flag: "🇧🇪",
    region: "Europe",
    coords: [4.5, 50.6],
    focusZoom: 5.2,
  },
  {
    iso: "191",
    name: "Croatia",
    flag: "🇭🇷",
    region: "Europe",
    coords: [16.0, 44.8],
    focusZoom: 4.8,
  },
  {
    iso: "203",
    name: "Czechia",
    flag: "🇨🇿",
    region: "Europe",
    coords: [15.5, 49.8],
    focusZoom: 4.8,
  },
  {
    iso: "250",
    name: "France",
    flag: "🇫🇷",
    region: "Europe",
    coords: [2.3, 46.6],
    focusZoom: 3.8,
  },
  {
    iso: "276",
    name: "Germany",
    flag: "🇩🇪",
    region: "Europe",
    coords: [10.4, 51.1],
    focusZoom: 4.0,
  },
  {
    iso: "300",
    name: "Greece",
    flag: "🇬🇷",
    region: "Europe",
    coords: [22.5, 39.0],
    focusZoom: 4.5,
  },
  {
    iso: "348",
    name: "Hungary",
    flag: "🇭🇺",
    region: "Europe",
    coords: [19.4, 47.2],
    focusZoom: 4.8,
  },
  {
    iso: "352",
    name: "Iceland",
    flag: "🇮🇸",
    region: "Europe",
    coords: [-19.0, 64.9],
    focusZoom: 3.8,
  },
  {
    iso: "380",
    name: "Italy",
    flag: "🇮🇹",
    region: "Europe",
    coords: [12.6, 42.6],
    focusZoom: 4.0,
  },
  {
    iso: "438",
    name: "Liechtenstein",
    flag: "🇱🇮",
    region: "Europe",
    coords: [9.5554, 47.166],
    focusZoom: 5.8,
    isMicrostate: true,
  },
  {
    iso: "442",
    name: "Luxembourg",
    flag: "🇱🇺",
    region: "Europe",
    coords: [6.13, 49.81],
    focusZoom: 5.8,
  },
  {
    iso: "528",
    name: "Netherlands",
    flag: "🇳🇱",
    region: "Europe",
    coords: [5.3, 52.2],
    focusZoom: 5.0,
  },
  {
    iso: "703",
    name: "Slovakia",
    flag: "🇸🇰",
    region: "Europe",
    coords: [19.5, 48.7],
    focusZoom: 5.0,
  },
  {
    iso: "705",
    name: "Slovenia",
    flag: "🇸🇮",
    region: "Europe",
    coords: [14.8, 46.1],
    focusZoom: 5.4,
  },
  {
    iso: "724",
    name: "Spain",
    flag: "🇪🇸",
    region: "Europe",
    coords: [-3.7, 40.3],
    focusZoom: 3.8,
  },
  {
    iso: "756",
    name: "Switzerland",
    flag: "🇨🇭",
    region: "Europe",
    coords: [8.2, 46.8],
    focusZoom: 5.0,
  },
  {
    iso: "336",
    name: "Vatican City",
    flag: "🇻🇦",
    region: "Europe",
    coords: [12.4534, 41.9029],
    focusZoom: 5.8,
    isMicrostate: true,
  },

  // Africa (1)
  {
    iso: "504",
    name: "Morocco",
    flag: "🇲🇦",
    region: "Africa",
    coords: [-7.1, 31.8],
    focusZoom: 3.6,
  },
];

export const VISITED_BY_ISO = new Map<string, VisitedCountry>(
  VISITED_COUNTRIES.map((country) => [country.iso, country]),
);

export const MICROSTATE_COUNTRIES = VISITED_COUNTRIES.filter(
  (country) => country.isMicrostate,
);

export function getCountriesByRegion(region: TravelRegion): VisitedCountry[] {
  return VISITED_COUNTRIES.filter((c) => c.region === region).sort((a, b) =>
    a.name.localeCompare(b.name),
  );
}
