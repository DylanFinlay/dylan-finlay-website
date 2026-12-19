/**
 * Data for the Europe & Morocco 2026 interactive travel map (/extra/europe-travel).
 *
 * Structured to be easy to tweak:
 * - STOPS preserves all 35 destinations visited in chronological order during
 *   the 4-month term living and working in Stuttgart (Jan – Apr 2026).
 * - TRIPS groups stops into the actual 18 weekend & multi-day adventures
 *   radiating from Stuttgart, with explicit transport legs so each trip can
 *   be isolated on the map without visual clutter.
 * - BOOKEND_HUBS, OUTBOUND_LEGS, and RETURN_LEGS capture the transatlantic
 *   journeys between Ottawa and Stuttgart.
 */

export type TransportMode = "train" | "flight" | "road";

export interface TravelStop {
  /** 1-based chronological order across the term. */
  order: number;
  id: string;
  name: string;
  /** Short label displayed directly on the map canvas. */
  shortLabel: string;
  country: string;
  /** ISO 3166-1 numeric code (3 digits) matching world-atlas TopoJSON ids. */
  countryIso: string;
  /** [longitude, latitude] in WGS84 decimal degrees. */
  coords: [number, number];
  /** Grouping key matching a TravelTrip.id. */
  tripId: string;
  /** Approximate month / timing window during the Jan–Apr 2026 term. */
  month: string;
  /** Primary transport mode used to reach this stop. */
  mode: TransportMode;
  /** Marks home base (Stuttgart). */
  isHomeBase?: boolean;
  /** Marks quick stopovers / brief explorations along a rail or bus route. */
  isBrief?: boolean;
  /** Extra context shown in the detail card (e.g. nearby peaks/villages). */
  subtitle?: string;
  note?: string;
  /** Optional matching photography album slug under /photography/[slug]. */
  photoAlbumSlug?: string;
  photoAlbumTitle?: string;
}

export interface RouteLeg {
  from: [number, number];
  to: [number, number];
  mode: TransportMode;
  fromLabel: string;
  toLabel: string;
}

export interface TravelTrip {
  id: string;
  title: string;
  month: string;
  /** Accent color from the site's ocean-blue / Mediterranean palette. */
  color: string;
  summary: string;
  /** Explicit route legs for this trip (including returns when loops differ). */
  legs: RouteLeg[];
  /** Whether a single-leg trip is an out-and-back (doubles distance in stats). */
  isRoundTripSingleLeg?: boolean;
  /** Optional photo album linked to this whole trip. */
  photoAlbumSlug?: string;
  photoAlbumTitle?: string;
}

export interface BookendHub {
  id: string;
  name: string;
  country: string;
  countryIso: string;
  coords: [number, number];
  role: "home" | "outbound-transit" | "return-transit";
  note: string;
}

export const STUTTGART_COORDS: [number, number] = [9.1829, 48.7758];
const COLOGNE_COORDS: [number, number] = [6.9603, 50.9375];
const GENEVA_COORDS: [number, number] = [6.1432, 46.2044];

export const BOOKEND_HUBS: BookendHub[] = [
  {
    id: "ottawa",
    name: "Ottawa",
    country: "Canada",
    countryIso: "124",
    coords: [-75.6972, 45.4215],
    role: "home",
    note: "Home in Canada. Departed early Jan 2026 and returned at the very end of April 2026.",
  },
  {
    id: "montreal",
    name: "Montreal",
    country: "Canada",
    countryIso: "124",
    coords: [-73.5673, 45.5017],
    role: "return-transit",
    note: "Final layover on the flight home: Stuttgart → Zurich → Montreal → Ottawa.",
  },
  {
    id: "frankfurt",
    name: "Frankfurt",
    country: "Germany",
    countryIso: "276",
    coords: [8.6821, 50.1109],
    role: "outbound-transit",
    note: "Landed from Ottawa via Paris in early Jan 2026, then trained south to Stuttgart to move in.",
  },
  {
    id: "geneva",
    name: "Geneva",
    country: "Switzerland",
    countryIso: "756",
    coords: GENEVA_COORDS,
    role: "return-transit",
    note: "Flew in from Marrakesh after Morocco, then took trains all the way back to Stuttgart for one last night.",
  },
];

export const OUTBOUND_LEGS: RouteLeg[] = [
  {
    from: [-75.6972, 45.4215],
    to: [2.3522, 48.8566],
    mode: "flight",
    fromLabel: "Ottawa",
    toLabel: "Paris",
  },
  {
    from: [2.3522, 48.8566],
    to: [8.6821, 50.1109],
    mode: "flight",
    fromLabel: "Paris",
    toLabel: "Frankfurt",
  },
  {
    from: [8.6821, 50.1109],
    to: STUTTGART_COORDS,
    mode: "train",
    fromLabel: "Frankfurt",
    toLabel: "Stuttgart",
  },
];

export const RETURN_LEGS: RouteLeg[] = [
  {
    from: STUTTGART_COORDS,
    to: [8.5417, 47.3769],
    mode: "flight",
    fromLabel: "Stuttgart",
    toLabel: "Zurich",
  },
  {
    from: [8.5417, 47.3769],
    to: [-73.5673, 45.5017],
    mode: "flight",
    fromLabel: "Zurich",
    toLabel: "Montreal",
  },
  {
    from: [-73.5673, 45.5017],
    to: [-75.6972, 45.4215],
    mode: "flight",
    fromLabel: "Montreal",
    toLabel: "Ottawa",
  },
];

export const STOPS: TravelStop[] = [
  {
    order: 1,
    id: "stuttgart",
    name: "Stuttgart",
    shortLabel: "Stuttgart",
    country: "Germany",
    countryIso: "276",
    coords: STUTTGART_COORDS,
    tripId: "home-base",
    month: "Jan – Apr 2026",
    mode: "train",
    isHomeBase: true,
    subtitle: "Home Base · 4 Months",
    note: "Lived and worked here from Jan to Apr 2026. Arrived via Ottawa → Paris → Frankfurt → Stuttgart, and used a 3-month continuous Eurail pass to travel every single weekend.",
    photoAlbumSlug: "Europe_2026_Dispos",
    photoAlbumTitle: "Europe 2026 Dispos",
  },
  {
    order: 2,
    id: "esslingen",
    name: "Esslingen",
    shortLabel: "Esslingen",
    country: "Germany",
    countryIso: "276",
    coords: [9.3075, 48.7427],
    tripId: "esslingen",
    month: "Jan 2026",
    mode: "train",
    subtitle: "Saturday Day Trip · Neckar Valley",
    note: "Quick Saturday train ride from Stuttgart to explore half-timbered streets and vineyard hillsides.",
    photoAlbumSlug: "Esslingen_Day_Trip_Jan_2026",
    photoAlbumTitle: "Esslingen Day Trip Jan 2026",
  },
  {
    order: 3,
    id: "heidelberg",
    name: "Heidelberg",
    shortLabel: "Heidelberg",
    country: "Germany",
    countryIso: "276",
    coords: [8.6724, 49.3988],
    tripId: "heidelberg",
    month: "Jan 2026",
    mode: "train",
    subtitle: "Sunday Day Trip · Baden-Württemberg",
    note: "Sunday train day trip north to Heidelberg Castle, Old Bridge, and the Neckar River.",
    photoAlbumSlug: "Heidelberg_Day_Trip_Jan_2026",
    photoAlbumTitle: "Heidelberg Day Trip Jan 2026",
  },
  {
    order: 4,
    id: "barcelona",
    name: "Barcelona",
    shortLabel: "Barcelona",
    country: "Spain",
    countryIso: "724",
    coords: [2.1734, 41.3851],
    tripId: "barcelona",
    month: "Jan 2026",
    mode: "flight",
    subtitle: "Direct Flight from Stuttgart",
    note: "Direct winter flight from Stuttgart down to Catalonia for Gaudí architecture and Mediterranean warmth.",
  },
  {
    order: 5,
    id: "munich",
    name: "Munich",
    shortLabel: "Munich",
    country: "Germany",
    countryIso: "276",
    coords: [11.582, 48.1351],
    tripId: "munich",
    month: "Jan 2026",
    mode: "train",
    subtitle: "Direct Train · Bavaria",
    note: "Direct train east from Stuttgart to spend a weekend exploring Munich.",
    photoAlbumSlug: "Munich_Jan_2026",
    photoAlbumTitle: "Munich Jan 2026",
  },
  {
    order: 6,
    id: "basel",
    name: "Basel",
    shortLabel: "Basel",
    country: "Switzerland",
    countryIso: "756",
    coords: [7.5886, 47.5596],
    tripId: "swiss-alps",
    month: "Jan 2026",
    mode: "train",
    isBrief: true,
    subtitle: "Brief Train Stop · Swiss Gateway",
    note: "Brief train stopover in Basel on the way south into the Bernese Oberland.",
  },
  {
    order: 7,
    id: "lauterbrunnen",
    name: "Interlaken, Lauterbrunnen, Mürren & Gimmelwald",
    shortLabel: "Lauterbrunnen",
    country: "Switzerland",
    countryIso: "756",
    coords: [7.9091, 46.5935],
    tripId: "swiss-alps",
    month: "Jan 2026",
    mode: "train",
    subtitle: "Bernese Oberland · Swiss Alps",
    note: "Glacial valley waterfalls, cogwheel railways, and cliffside villages. Trained back from Interlaken to Stuttgart via Karlsruhe.",
    photoAlbumSlug: "Lauterbrunnen_Gimmelwald_Jan_2026",
    photoAlbumTitle: "Lauterbrunnen Gimmelwald Jan 2026",
  },
  {
    order: 8,
    id: "oberstdorf",
    name: "Oberstdorf (Fellhorn & Kanzelwand)",
    shortLabel: "Oberstdorf",
    country: "Germany / Austria",
    countryIso: "276",
    coords: [10.2793, 47.4099],
    tripId: "oberstdorf-ulm",
    month: "Feb 2026",
    mode: "train",
    subtitle: "Allgäu Alps · Straddling Germany & Austria",
    note: "Alpine ridges at Fellhorn and Kanzelwand right on the German–Austrian border.",
    photoAlbumSlug: "Oberstdorf_and_Ulm_Feb_2026",
    photoAlbumTitle: "Oberstdorf and Ulm Feb 2026",
  },
  {
    order: 9,
    id: "ulm",
    name: "Ulm",
    shortLabel: "Ulm",
    country: "Germany",
    countryIso: "276",
    coords: [9.9876, 48.4011],
    tripId: "oberstdorf-ulm",
    month: "Feb 2026",
    mode: "train",
    isBrief: true,
    subtitle: "Train Stop · Ulm Minster",
    note: "Stopped between trains on the way back from Oberstdorf to walk into town and see the cathedral.",
    photoAlbumSlug: "Oberstdorf_and_Ulm_Feb_2026",
    photoAlbumTitle: "Oberstdorf and Ulm Feb 2026",
  },
  {
    order: 10,
    id: "paris",
    name: "Paris",
    shortLabel: "Paris",
    country: "France",
    countryIso: "250",
    coords: [2.3522, 48.8566],
    tripId: "paris-milan-como",
    month: "Feb 2026",
    mode: "train",
    subtitle: "First Leg · Delayed Rail from Stuttgart",
    note: "Took the train from Stuttgart (which got delayed and took forever!) before flying onward to Milan for the Winter Olympics.",
  },
  {
    order: 11,
    id: "milan",
    name: "Milan",
    shortLabel: "Milan",
    country: "Italy",
    countryIso: "380",
    coords: [9.19, 45.4642],
    tripId: "paris-milan-como",
    month: "Feb 2026",
    mode: "flight",
    subtitle: "2026 Winter Olympics · Team Canada Hockey",
    note: "Flew in from Paris for the 2026 Winter Olympics, where I watched Men's Team Canada hockey play against France!",
    photoAlbumSlug: "Milano_Como_Feb_2026",
    photoAlbumTitle: "Milano Como Feb 2026",
  },
  {
    order: 12,
    id: "lake-como",
    name: "Menaggio / Varenna / Bellano",
    shortLabel: "Lake Como",
    country: "Italy",
    countryIso: "380",
    coords: [9.2577, 46.017],
    tripId: "paris-milan-como",
    month: "Feb 2026",
    mode: "train",
    subtitle: "Lake Como · Train + Ferry",
    note: "Trained north from Milan to Varenna, then took the ferry across Lake Como to stay in Menaggio and explore Bellano.",
    photoAlbumSlug: "Milano_Como_Feb_2026",
    photoAlbumTitle: "Milano Como Feb 2026",
  },
  {
    order: 13,
    id: "lugano",
    name: "Lugano",
    shortLabel: "Lugano",
    country: "Switzerland",
    countryIso: "756",
    coords: [8.9511, 46.0037],
    tripId: "paris-milan-como",
    month: "Feb 2026",
    mode: "road",
    isBrief: true,
    subtitle: "Quick Stop · Bus from Menaggio",
    note: "Bussed across the border from Menaggio for a quick stop by Lake Lugano before catching Swiss trains north toward home.",
  },
  {
    order: 14,
    id: "zurich",
    name: "Zurich",
    shortLabel: "Zurich",
    country: "Switzerland",
    countryIso: "756",
    coords: [8.5417, 47.3769],
    tripId: "paris-milan-como",
    month: "Feb 2026",
    mode: "train",
    isBrief: true,
    subtitle: "A Few Hours · Train Ride Home",
    note: "Spent a few hours exploring Zurich on the train ride back from Lugano to Stuttgart (and passed through again flying home in April).",
  },
  {
    order: 15,
    id: "brussels",
    name: "Brussels",
    shortLabel: "Brussels",
    country: "Belgium",
    countryIso: "056",
    coords: [4.3517, 50.8503],
    tripId: "benelux",
    month: "Feb 2026",
    mode: "train",
    subtitle: "Benelux Loop · Rail via Frankfurt",
    note: "Trained from Stuttgart to Frankfurt and onward to Brussels to kick off a Benelux weekend.",
  },
  {
    order: 16,
    id: "luxembourg",
    name: "Luxembourg",
    shortLabel: "Luxembourg",
    country: "Luxembourg",
    countryIso: "442",
    coords: [6.1319, 49.6116],
    tripId: "benelux",
    month: "Feb 2026",
    mode: "train",
    subtitle: "Benelux Loop · Cliffside Old Town",
    note: "Headed south from Brussels into Luxembourg before training back home to Stuttgart.",
  },
  {
    order: 17,
    id: "vienna",
    name: "Vienna",
    shortLabel: "Vienna",
    country: "Austria",
    countryIso: "040",
    coords: [16.3738, 48.2082],
    tripId: "danube",
    month: "Feb 2026",
    mode: "train",
    subtitle: "Night Train from Stuttgart",
    note: "Took the overnight train straight from Stuttgart to Vienna, hopped over to Bratislava for a morning, then returned to Vienna for the rest of the trip.",
  },
  {
    order: 18,
    id: "bratislava",
    name: "Bratislava",
    shortLabel: "Bratislava",
    country: "Slovakia",
    countryIso: "703",
    coords: [17.1077, 48.1486],
    tripId: "danube",
    month: "Feb 2026",
    mode: "train",
    subtitle: "Morning Side Trip from Vienna",
    note: "Quick morning train ride from Vienna along the Danube to explore Bratislava's castle and old town before heading back.",
    photoAlbumSlug: "Bratislava_Feb_2026",
    photoAlbumTitle: "Bratislava Feb 2026",
  },
  {
    order: 19,
    id: "salzburg",
    name: "Salzburg",
    shortLabel: "Salzburg",
    country: "Austria",
    countryIso: "040",
    coords: [13.055, 47.8095],
    tripId: "austria-alps",
    month: "Mar 2026",
    mode: "train",
    subtitle: "First Stop · Alpine Rail Loop",
    note: "Baroque old town and Hohensalzburg Fortress kicking off a multi-stop alpine rail trip.",
  },
  {
    order: 20,
    id: "hallstatt",
    name: "Hallstatt + Bad Goisern",
    shortLabel: "Hallstatt",
    country: "Austria",
    countryIso: "040",
    coords: [13.6493, 47.5622],
    tripId: "austria-alps",
    month: "Mar 2026",
    mode: "train",
    subtitle: "Salzkammergut Lake District",
    note: "Lakeside views in Hallstatt and neighbouring Bad Goisern deep in the Austrian Alps.",
  },
  {
    order: 21,
    id: "innsbruck",
    name: "Innsbruck",
    shortLabel: "Innsbruck",
    country: "Austria",
    countryIso: "040",
    coords: [11.4041, 47.2692],
    tripId: "austria-alps",
    month: "Mar 2026",
    mode: "train",
    subtitle: "Overnight Rest Stop · Tyrol",
    note: "Stopped here and stayed one night as a rest spot between alpine train rides before heading west to Liechtenstein.",
  },
  {
    order: 22,
    id: "vaduz",
    name: "Vaduz",
    shortLabel: "Vaduz",
    country: "Liechtenstein",
    countryIso: "438",
    coords: [9.5209, 47.141],
    tripId: "austria-alps",
    month: "Mar 2026",
    mode: "road",
    subtitle: "Train + Bus · Principality of Liechtenstein",
    note: "Trained Innsbruck → Feldkirch, bussed into Vaduz to explore all day, then bussed to Sargans (Switzerland) and caught trains back to Stuttgart.",
  },
  {
    order: 23,
    id: "budapest",
    name: "Budapest",
    shortLabel: "Budapest",
    country: "Hungary",
    countryIso: "348",
    coords: [19.0402, 47.4979],
    tripId: "budapest",
    month: "Mar 2026",
    mode: "train",
    subtitle: "Night Train Out · Sunday Rail Back",
    note: "Took the night train from Stuttgart to Budapest, then made the full Sunday train trek back via Munich to Stuttgart.",
  },
  {
    order: 24,
    id: "prague",
    name: "Prague",
    shortLabel: "Prague",
    country: "Czechia",
    countryIso: "203",
    coords: [14.4378, 50.0755],
    tripId: "prague",
    month: "Mar 2026",
    mode: "train",
    subtitle: "Weekend Rail · Via Munich & Nuremberg",
    note: "Left early Friday afternoon via Munich to Prague, and returned Sunday through Schwandorf and Nuremberg back to Stuttgart.",
  },
  {
    order: 25,
    id: "worgl",
    name: "Wörgl",
    shortLabel: "Wörgl",
    country: "Austria",
    countryIso: "040",
    coords: [12.0637, 47.4892],
    tripId: "dolomites",
    month: "Mar 2026",
    mode: "train",
    isBrief: true,
    subtitle: "Brief Stroll · Between Trains",
    note: "Had a little spare time between trains on the way to Bolzano, so stepped out for a quick walk around town.",
  },
  {
    order: 26,
    id: "bolzano",
    name: "Bolzano",
    shortLabel: "Bolzano",
    country: "Italy",
    countryIso: "380",
    coords: [11.3548, 46.4983],
    tripId: "dolomites",
    month: "Mar 2026",
    mode: "train",
    subtitle: "South Tyrol · Dolomites Base",
    note: "Base town for exploring the Dolomites. Returned home via Bolzano → Munich → Stuttgart by train.",
    photoAlbumSlug: "Bolzano_Dolomites_Mar_2026",
    photoAlbumTitle: "Bolzano Dolomites Mar 2026",
  },
  {
    order: 27,
    id: "ortisei",
    name: "Ortisei + Alpe di Siusi",
    shortLabel: "Ortisei",
    country: "Italy",
    countryIso: "380",
    coords: [11.6716, 46.575],
    tripId: "dolomites",
    month: "Mar 2026",
    mode: "road",
    subtitle: "Val Gardena · Dolomites",
    note: "High alpine meadow plateau of Alpe di Siusi framed by jagged Dolomite peaks.",
    photoAlbumSlug: "Bolzano_Dolomites_Mar_2026",
    photoAlbumTitle: "Bolzano Dolomites Mar 2026",
  },
  {
    order: 28,
    id: "lago-di-carezza",
    name: "Lago di Carezza",
    shortLabel: "Lago di Carezza",
    country: "Italy",
    countryIso: "380",
    coords: [11.5752, 46.4092],
    tripId: "dolomites",
    month: "Mar 2026",
    mode: "road",
    subtitle: "Karersee · Dolomites",
    note: "Emerald mountain lake mirroring the Latemar massif in South Tyrol.",
    photoAlbumSlug: "Bolzano_Dolomites_Mar_2026",
    photoAlbumTitle: "Bolzano Dolomites Mar 2026",
  },
  {
    order: 29,
    id: "dubrovnik",
    name: "Dubrovnik",
    shortLabel: "Dubrovnik",
    country: "Croatia",
    countryIso: "191",
    coords: [18.0944, 42.6507],
    tripId: "dubrovnik-berlin",
    month: "Mar / Apr 2026",
    mode: "flight",
    subtitle: "Old Town · Flight from Baden-Baden",
    note: "Trained from Stuttgart to Karlsruhe/Baden-Baden Airport, flew straight to Dubrovnik, and spent a few great days staying right in the Old Town.",
  },
  {
    order: 30,
    id: "berlin",
    name: "Berlin",
    shortLabel: "Berlin",
    country: "Germany",
    countryIso: "276",
    coords: [13.405, 52.52],
    tripId: "dubrovnik-berlin",
    month: "Apr 2026",
    mode: "flight",
    subtitle: "Flight from Dubrovnik · Direct Train Home",
    note: "Flew north from Dubrovnik to Berlin, spent a night exploring the city, then caught a direct train back to Stuttgart.",
  },
  {
    order: 31,
    id: "lake-bled",
    name: "Lake Bled",
    shortLabel: "Lake Bled",
    country: "Slovenia",
    countryIso: "705",
    coords: [14.0938, 46.3636],
    tripId: "lake-bled",
    month: "Apr 2026",
    mode: "train",
    subtitle: "Night Train from Stuttgart · Julian Alps",
    note: "Took the overnight train from Stuttgart to Slovenia for island church views and spring alpine light.",
    photoAlbumSlug: "Lake_Bled_Apr_2026",
    photoAlbumTitle: "Lake Bled Apr 2026",
  },
  {
    order: 32,
    id: "amsterdam",
    name: "Amsterdam",
    shortLabel: "Amsterdam",
    country: "Netherlands",
    countryIso: "528",
    coords: [4.9041, 52.3676],
    tripId: "amsterdam",
    month: "Apr 2026",
    mode: "train",
    subtitle: "Met My Brother · Wild Overnight Rail Saga",
    note: "Trained to Munich to try the new sleep-pod night train, missed a German platform change, and ended up riding regular trains all night (Munich → Düsseldorf right back past Stuttgart → Utrecht → Schiphol) with barely any sleep to meet my brother flying in from Canada! Returned via Düsseldorf.",
  },
  {
    order: 33,
    id: "agadir",
    name: "Agadir + Tamraght",
    shortLabel: "Agadir",
    country: "Morocco",
    countryIso: "504",
    coords: [-9.64, 30.48],
    tripId: "morocco",
    month: "Late Apr 2026",
    mode: "flight",
    subtitle: "Train to Cologne · Flight to Atlantic Coast",
    note: "Trained Stuttgart → Mannheim → Cologne, then flew Cologne → Agadir to kick off the week-long Morocco finale on the coast in Agadir and Tamraght.",
  },
  {
    order: 34,
    id: "marrakesh",
    name: "Marrakesh",
    shortLabel: "Marrakesh",
    country: "Morocco",
    countryIso: "504",
    coords: [-7.9811, 31.6295],
    tripId: "morocco",
    month: "Late Apr 2026",
    mode: "road",
    subtitle: "Bus from Agadir · Plus 1 Extra Night After Sahara",
    note: "Took the bus inland from Agadir to Marrakesh, and later flew back here from the Sahara for one last night before flying Marrakesh → Geneva and training back to Stuttgart.",
  },
  {
    order: 35,
    id: "merzouga",
    name: "Merzouga + Erg Chebbi",
    shortLabel: "Merzouga",
    country: "Morocco",
    countryIso: "504",
    coords: [-4.0133, 31.0802],
    tripId: "morocco",
    month: "Late Apr 2026",
    mode: "flight",
    subtitle: "Flight via Errachidia · Sahara Camel Camp",
    note: "Flew Marrakesh → Errachidia, taxied out to Merzouga, and rode camels into a desert camp in the Erg Chebbi dunes before flying back to Marrakesh.",
  },
];

export const TRIPS: TravelTrip[] = [
  {
    id: "home-base",
    title: "Stuttgart (Home Base)",
    month: "Jan – Apr 2026",
    color: "#fb8500",
    summary:
      "Lived and worked in Stuttgart for 4 months with a 3-month continuous Eurail pass, heading out every single weekend.",
    legs: [],
    photoAlbumSlug: "Europe_2026_Dispos",
    photoAlbumTitle: "Europe 2026 Dispos",
  },
  {
    id: "esslingen",
    title: "Esslingen Day Trip",
    month: "Jan 2026",
    color: "#0077b6",
    summary: "Saturday day trip by train just down the Neckar from Stuttgart.",
    isRoundTripSingleLeg: true,
    legs: [
      {
        from: STUTTGART_COORDS,
        to: [9.3075, 48.7427],
        mode: "train",
        fromLabel: "Stuttgart",
        toLabel: "Esslingen",
      },
    ],
    photoAlbumSlug: "Esslingen_Day_Trip_Jan_2026",
    photoAlbumTitle: "Esslingen Day Trip Jan 2026",
  },
  {
    id: "heidelberg",
    title: "Heidelberg Day Trip",
    month: "Jan 2026",
    color: "#0096c7",
    summary: "Sunday day trip by train north to Heidelberg.",
    isRoundTripSingleLeg: true,
    legs: [
      {
        from: STUTTGART_COORDS,
        to: [8.6724, 49.3988],
        mode: "train",
        fromLabel: "Stuttgart",
        toLabel: "Heidelberg",
      },
    ],
    photoAlbumSlug: "Heidelberg_Day_Trip_Jan_2026",
    photoAlbumTitle: "Heidelberg Day Trip Jan 2026",
  },
  {
    id: "barcelona",
    title: "Barcelona",
    month: "Jan 2026",
    color: "#e76f51",
    summary: "Direct flight from Stuttgart for a sunny Mediterranean weekend.",
    isRoundTripSingleLeg: true,
    legs: [
      {
        from: STUTTGART_COORDS,
        to: [2.1734, 41.3851],
        mode: "flight",
        fromLabel: "Stuttgart",
        toLabel: "Barcelona",
      },
    ],
  },
  {
    id: "munich",
    title: "Munich",
    month: "Jan 2026",
    color: "#023e8a",
    summary: "Direct train east from Stuttgart to Bavaria's capital.",
    isRoundTripSingleLeg: true,
    legs: [
      {
        from: STUTTGART_COORDS,
        to: [11.582, 48.1351],
        mode: "train",
        fromLabel: "Stuttgart",
        toLabel: "Munich",
      },
    ],
    photoAlbumSlug: "Munich_Jan_2026",
    photoAlbumTitle: "Munich Jan 2026",
  },
  {
    id: "swiss-alps",
    title: "Swiss Alps (Basel & Bernese Oberland)",
    month: "Jan 2026",
    color: "#219ebc",
    summary:
      "Train south via Basel into Interlaken, Lauterbrunnen, Mürren, and Gimmelwald, returning through Karlsruhe.",
    legs: [
      {
        from: STUTTGART_COORDS,
        to: [7.5886, 47.5596],
        mode: "train",
        fromLabel: "Stuttgart",
        toLabel: "Basel",
      },
      {
        from: [7.5886, 47.5596],
        to: [7.9091, 46.5935],
        mode: "train",
        fromLabel: "Basel",
        toLabel: "Lauterbrunnen",
      },
      {
        from: [7.9091, 46.5935],
        to: STUTTGART_COORDS,
        mode: "train",
        fromLabel: "Interlaken",
        toLabel: "Stuttgart",
      },
    ],
    photoAlbumSlug: "Lauterbrunnen_Gimmelwald_Jan_2026",
    photoAlbumTitle: "Lauterbrunnen Gimmelwald Jan 2026",
  },
  {
    id: "oberstdorf-ulm",
    title: "Oberstdorf & Ulm",
    month: "Feb 2026",
    color: "#2a9d8f",
    summary:
      "Fellhorn & Kanzelwand on the German–Austrian border, plus a train stop in Ulm to see the cathedral.",
    legs: [
      {
        from: STUTTGART_COORDS,
        to: [10.2793, 47.4099],
        mode: "train",
        fromLabel: "Stuttgart",
        toLabel: "Oberstdorf",
      },
      {
        from: [10.2793, 47.4099],
        to: [9.9876, 48.4011],
        mode: "train",
        fromLabel: "Oberstdorf",
        toLabel: "Ulm",
      },
      {
        from: [9.9876, 48.4011],
        to: STUTTGART_COORDS,
        mode: "train",
        fromLabel: "Ulm",
        toLabel: "Stuttgart",
      },
    ],
    photoAlbumSlug: "Oberstdorf_and_Ulm_Feb_2026",
    photoAlbumTitle: "Oberstdorf and Ulm Feb 2026",
  },
  {
    id: "paris-milan-como",
    title: "Paris, Milan Olympics & Lake Como",
    month: "Feb 2026",
    color: "#3a86ff",
    summary:
      "Delayed train to Paris, flight to Milan for 2026 Winter Olympics hockey (Canada vs France!), Lake Como ferry to Menaggio, bus to Lugano, and trains home via Zurich.",
    legs: [
      {
        from: STUTTGART_COORDS,
        to: [2.3522, 48.8566],
        mode: "train",
        fromLabel: "Stuttgart",
        toLabel: "Paris",
      },
      {
        from: [2.3522, 48.8566],
        to: [9.19, 45.4642],
        mode: "flight",
        fromLabel: "Paris",
        toLabel: "Milan",
      },
      {
        from: [9.19, 45.4642],
        to: [9.2577, 46.017],
        mode: "train",
        fromLabel: "Milan",
        toLabel: "Lake Como",
      },
      {
        from: [9.2577, 46.017],
        to: [8.9511, 46.0037],
        mode: "road",
        fromLabel: "Menaggio",
        toLabel: "Lugano",
      },
      {
        from: [8.9511, 46.0037],
        to: [8.5417, 47.3769],
        mode: "train",
        fromLabel: "Lugano",
        toLabel: "Zurich",
      },
      {
        from: [8.5417, 47.3769],
        to: STUTTGART_COORDS,
        mode: "train",
        fromLabel: "Zurich",
        toLabel: "Stuttgart",
      },
    ],
    photoAlbumSlug: "Milano_Como_Feb_2026",
    photoAlbumTitle: "Milano Como Feb 2026",
  },
  {
    id: "benelux",
    title: "Brussels & Luxembourg",
    month: "Feb 2026",
    color: "#f0a500",
    summary:
      "Rail loop northwest through Frankfurt to Brussels, then down through Luxembourg back to Stuttgart.",
    legs: [
      {
        from: STUTTGART_COORDS,
        to: [4.3517, 50.8503],
        mode: "train",
        fromLabel: "Stuttgart",
        toLabel: "Brussels",
      },
      {
        from: [4.3517, 50.8503],
        to: [6.1319, 49.6116],
        mode: "train",
        fromLabel: "Brussels",
        toLabel: "Luxembourg",
      },
      {
        from: [6.1319, 49.6116],
        to: STUTTGART_COORDS,
        mode: "train",
        fromLabel: "Luxembourg",
        toLabel: "Stuttgart",
      },
    ],
  },
  {
    id: "danube",
    title: "Vienna & Bratislava",
    month: "Feb 2026",
    color: "#d62828",
    summary:
      "Overnight train to Vienna, quick morning rail hop to explore Bratislava, then back to Vienna before returning to Stuttgart.",
    legs: [
      {
        from: STUTTGART_COORDS,
        to: [16.3738, 48.2082],
        mode: "train",
        fromLabel: "Stuttgart",
        toLabel: "Vienna",
      },
      {
        from: [16.3738, 48.2082],
        to: [17.1077, 48.1486],
        mode: "train",
        fromLabel: "Vienna",
        toLabel: "Bratislava",
      },
      {
        from: [17.1077, 48.1486],
        to: [16.3738, 48.2082],
        mode: "train",
        fromLabel: "Bratislava",
        toLabel: "Vienna",
      },
      {
        from: [16.3738, 48.2082],
        to: STUTTGART_COORDS,
        mode: "train",
        fromLabel: "Vienna",
        toLabel: "Stuttgart",
      },
    ],
    photoAlbumSlug: "Bratislava_Feb_2026",
    photoAlbumTitle: "Bratislava Feb 2026",
  },
  {
    id: "austria-alps",
    title: "Salzburg, Hallstatt, Innsbruck & Vaduz",
    month: "Mar 2026",
    color: "#57a99a",
    summary:
      "Salzburg and Hallstatt, an overnight rest stop in Innsbruck, train/bus into Liechtenstein for a full day in Vaduz, and rail back via Sargans.",
    legs: [
      {
        from: STUTTGART_COORDS,
        to: [13.055, 47.8095],
        mode: "train",
        fromLabel: "Stuttgart",
        toLabel: "Salzburg",
      },
      {
        from: [13.055, 47.8095],
        to: [13.6493, 47.5622],
        mode: "train",
        fromLabel: "Salzburg",
        toLabel: "Hallstatt",
      },
      {
        from: [13.6493, 47.5622],
        to: [11.4041, 47.2692],
        mode: "train",
        fromLabel: "Hallstatt",
        toLabel: "Innsbruck",
      },
      {
        from: [11.4041, 47.2692],
        to: [9.5209, 47.141],
        mode: "road",
        fromLabel: "Innsbruck",
        toLabel: "Vaduz",
      },
      {
        from: [9.5209, 47.141],
        to: STUTTGART_COORDS,
        mode: "train",
        fromLabel: "Vaduz",
        toLabel: "Stuttgart",
      },
    ],
  },
  {
    id: "budapest",
    title: "Budapest",
    month: "Mar 2026",
    color: "#c1121f",
    summary:
      "Night train east from Stuttgart to Budapest, and an all-day Sunday train run home via Munich.",
    isRoundTripSingleLeg: true,
    legs: [
      {
        from: STUTTGART_COORDS,
        to: [19.0402, 47.4979],
        mode: "train",
        fromLabel: "Stuttgart",
        toLabel: "Budapest",
      },
    ],
  },
  {
    id: "prague",
    title: "Prague",
    month: "Mar 2026",
    color: "#8338ec",
    summary:
      "Left Friday afternoon via Munich to Prague; trained back Sunday via Schwandorf and Nuremberg.",
    isRoundTripSingleLeg: true,
    legs: [
      {
        from: STUTTGART_COORDS,
        to: [14.4378, 50.0755],
        mode: "train",
        fromLabel: "Stuttgart",
        toLabel: "Prague",
      },
    ],
  },
  {
    id: "dolomites",
    title: "Bolzano & The Dolomites",
    month: "Mar 2026",
    color: "#0077b6",
    summary:
      "Quick walk in Wörgl between trains on the way to Bolzano, Ortisei, Alpe di Siusi, and Lago di Carezza, returning via Munich.",
    legs: [
      {
        from: STUTTGART_COORDS,
        to: [12.0637, 47.4892],
        mode: "train",
        fromLabel: "Stuttgart",
        toLabel: "Wörgl",
      },
      {
        from: [12.0637, 47.4892],
        to: [11.3548, 46.4983],
        mode: "train",
        fromLabel: "Wörgl",
        toLabel: "Bolzano",
      },
      {
        from: [11.3548, 46.4983],
        to: [11.6716, 46.575],
        mode: "road",
        fromLabel: "Bolzano",
        toLabel: "Ortisei",
      },
      {
        from: [11.6716, 46.575],
        to: [11.5752, 46.4092],
        mode: "road",
        fromLabel: "Ortisei",
        toLabel: "Lago di Carezza",
      },
      {
        from: [11.3548, 46.4983],
        to: STUTTGART_COORDS,
        mode: "train",
        fromLabel: "Bolzano",
        toLabel: "Stuttgart",
      },
    ],
    photoAlbumSlug: "Bolzano_Dolomites_Mar_2026",
    photoAlbumTitle: "Bolzano Dolomites Mar 2026",
  },
  {
    id: "dubrovnik-berlin",
    title: "Dubrovnik & Berlin",
    month: "Mar / Apr 2026",
    color: "#00b4d8",
    summary:
      "Flew out of Karlsruhe/Baden-Baden to Dubrovnik's Old Town, flew north to Berlin for a night, then took a direct train back to Stuttgart.",
    legs: [
      {
        from: STUTTGART_COORDS,
        to: [18.0944, 42.6507],
        mode: "flight",
        fromLabel: "Stuttgart / FKB",
        toLabel: "Dubrovnik",
      },
      {
        from: [18.0944, 42.6507],
        to: [13.405, 52.52],
        mode: "flight",
        fromLabel: "Dubrovnik",
        toLabel: "Berlin",
      },
      {
        from: [13.405, 52.52],
        to: STUTTGART_COORDS,
        mode: "train",
        fromLabel: "Berlin",
        toLabel: "Stuttgart",
      },
    ],
  },
  {
    id: "lake-bled",
    title: "Lake Bled",
    month: "Apr 2026",
    color: "#2a9d8f",
    summary: "Overnight train straight from Stuttgart to Slovenia's Julian Alps.",
    isRoundTripSingleLeg: true,
    legs: [
      {
        from: STUTTGART_COORDS,
        to: [14.0938, 46.3636],
        mode: "train",
        fromLabel: "Stuttgart",
        toLabel: "Lake Bled",
      },
    ],
    photoAlbumSlug: "Lake_Bled_Apr_2026",
    photoAlbumTitle: "Lake Bled Apr 2026",
  },
  {
    id: "amsterdam",
    title: "Amsterdam (The Missed Night Train)",
    month: "Apr 2026",
    color: "#fb8500",
    summary:
      "Detoured to Munich for the sleep-pod night train, missed a German platform change, and rode overnight trains via Düsseldorf & Utrecht to meet my brother!",
    legs: [
      {
        from: STUTTGART_COORDS,
        to: [11.582, 48.1351],
        mode: "train",
        fromLabel: "Stuttgart",
        toLabel: "Munich",
      },
      {
        from: [11.582, 48.1351],
        to: [4.9041, 52.3676],
        mode: "train",
        fromLabel: "Munich (via Düsseldorf)",
        toLabel: "Amsterdam",
      },
      {
        from: [4.9041, 52.3676],
        to: STUTTGART_COORDS,
        mode: "train",
        fromLabel: "Amsterdam",
        toLabel: "Stuttgart",
      },
    ],
  },
  {
    id: "morocco",
    title: "Morocco Week-Long Finale",
    month: "Late Apr 2026",
    color: "#e07a5f",
    summary:
      "Train to Cologne, flew to Agadir & Tamraght, bus to Marrakesh, flight via Errachidia to camel camp at Erg Chebbi, then back via Marrakesh, flight to Geneva, and trains home to Stuttgart.",
    legs: [
      {
        from: STUTTGART_COORDS,
        to: COLOGNE_COORDS,
        mode: "train",
        fromLabel: "Stuttgart",
        toLabel: "Cologne",
      },
      {
        from: COLOGNE_COORDS,
        to: [-9.64, 30.48],
        mode: "flight",
        fromLabel: "Cologne",
        toLabel: "Agadir",
      },
      {
        from: [-9.64, 30.48],
        to: [-7.9811, 31.6295],
        mode: "road",
        fromLabel: "Agadir",
        toLabel: "Marrakesh",
      },
      {
        from: [-7.9811, 31.6295],
        to: [-4.0133, 31.0802],
        mode: "flight",
        fromLabel: "Marrakesh",
        toLabel: "Merzouga (via Errachidia)",
      },
      {
        from: [-4.0133, 31.0802],
        to: [-7.9811, 31.6295],
        mode: "flight",
        fromLabel: "Merzouga",
        toLabel: "Marrakesh",
      },
      {
        from: [-7.9811, 31.6295],
        to: GENEVA_COORDS,
        mode: "flight",
        fromLabel: "Marrakesh",
        toLabel: "Geneva",
      },
      {
        from: GENEVA_COORDS,
        to: STUTTGART_COORDS,
        mode: "train",
        fromLabel: "Geneva",
        toLabel: "Stuttgart",
      },
    ],
  },
];

/**
 * ISO 3166-1 numeric codes of every country visited during the Europe & Morocco
 * term (used to shade visited nations on the map).
 */
export const VISITED_COUNTRY_ISOS = new Set<string>([
  "276", // Germany
  "724", // Spain
  "756", // Switzerland
  "040", // Austria
  "250", // France
  "380", // Italy
  "056", // Belgium
  "442", // Luxembourg
  "703", // Slovakia
  "438", // Liechtenstein
  "348", // Hungary
  "203", // Czechia
  "191", // Croatia
  "705", // Slovenia
  "528", // Netherlands
  "504", // Morocco
]);

export const VISITED_COUNTRY_LIST: { iso: string; name: string; flag: string }[] = [
  { iso: "276", name: "Germany", flag: "🇩🇪" },
  { iso: "724", name: "Spain", flag: "🇪🇸" },
  { iso: "756", name: "Switzerland", flag: "🇨🇭" },
  { iso: "040", name: "Austria", flag: "🇦🇹" },
  { iso: "250", name: "France", flag: "🇫🇷" },
  { iso: "380", name: "Italy", flag: "🇮🇹" },
  { iso: "056", name: "Belgium", flag: "🇧🇪" },
  { iso: "442", name: "Luxembourg", flag: "🇱🇺" },
  { iso: "703", name: "Slovakia", flag: "🇸🇰" },
  { iso: "438", name: "Liechtenstein", flag: "🇱🇮" },
  { iso: "348", name: "Hungary", flag: "🇭🇺" },
  { iso: "203", name: "Czechia", flag: "🇨🇿" },
  { iso: "191", name: "Croatia", flag: "🇭🇷" },
  { iso: "705", name: "Slovenia", flag: "🇸🇮" },
  { iso: "528", name: "Netherlands", flag: "🇳🇱" },
  { iso: "504", name: "Morocco", flag: "🇲🇦" },
];

/** Great-circle distance between two [lng, lat] points in kilometres. */
export function haversineKm(a: [number, number], b: [number, number]): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b[1] - a[1]);
  const dLon = toRad(b[0] - a[0]);
  const lat1 = toRad(a[1]);
  const lat2 = toRad(b[1]);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function getTripById(id: string): TravelTrip | undefined {
  return TRIPS.find((t) => t.id === id);
}

export function getStopsForTrip(tripId: string): TravelStop[] {
  return STOPS.filter((s) => s.tripId === tripId);
}
