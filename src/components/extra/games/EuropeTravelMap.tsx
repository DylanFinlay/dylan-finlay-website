"use client";

import europeAtlasRaw from "@/content/extra/europe-atlas.json";
import {
  BOOKEND_HUBS,
  OUTBOUND_LEGS,
  RETURN_LEGS,
  STOPS,
  STUTTGART_COORDS,
  TRIPS,
  VISITED_COUNTRY_ISOS,
  VISITED_COUNTRY_LIST,
  getStopsForTrip,
  getTripById,
  haversineKm,
  type TransportMode,
  type TravelStop,
  type TravelTrip,
} from "@/content/extra/europe-travels";
import { geoGraticule10, geoMercator, geoPath } from "d3-geo";
import type { Feature, FeatureCollection, Geometry } from "geojson";
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  Compass,
  Eye,
  EyeOff,
  Globe,
  Home,
  MapPin,
  Pause,
  Plane,
  Play,
  RotateCcw,
  Route,
  Sparkles,
  Train,
  Car,
  ZoomIn,
  ZoomOut,
  X,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { feature } from "topojson-client";
import type { GeometryCollection, Topology } from "topojson-specification";

/* ------------------------------------------------------------------ */
/*  Constants & Static Map Geometry (computed once at module load)    */
/* ------------------------------------------------------------------ */

const MAP_W = 960;
const MAP_H = 660;

type AtlasBundle = {
  europe50m: Topology<{ countries: GeometryCollection<{ name: string }> }>;
  context110m: Topology<{ countries: GeometryCollection<{ name: string }> }>;
};

const atlas = europeAtlasRaw as unknown as AtlasBundle;

const projection = geoMercator()
  .center([7.5, 43.2])
  .scale(900)
  .translate([MAP_W / 2, MAP_H / 2]);

const pathGenerator = geoPath(projection);

interface RenderedCountry {
  id: string;
  name: string;
  d: string;
  visited: boolean;
  isHomeCountry: boolean;
}

function buildCountryPaths(): RenderedCountry[] {
  const fc50 = feature(
    atlas.europe50m,
    atlas.europe50m.objects.countries,
  ) as unknown as FeatureCollection<Geometry, { name: string }>;
  const fc110 = feature(
    atlas.context110m,
    atlas.context110m.objects.countries,
  ) as unknown as FeatureCollection<Geometry, { name: string }>;

  const toRendered = (f: Feature<Geometry, { name: string }>): RenderedCountry | null => {
    const d = pathGenerator(f);
    if (!d) return null;
    const id = String(f.id ?? f.properties?.name ?? "");
    return {
      id,
      name: f.properties?.name ?? id,
      d,
      visited: VISITED_COUNTRY_ISOS.has(id),
      isHomeCountry: id === "124",
    };
  };

  const results: RenderedCountry[] = [];
  for (const f of fc110.features) {
    const item = toRendered(f);
    if (item) results.push(item);
  }
  for (const f of fc50.features) {
    const item = toRendered(f);
    if (item) results.push(item);
  }
  return results;
}

const COUNTRIES = buildCountryPaths();
const GRATICULE_PATH = pathGenerator(geoGraticule10()) ?? "";

function projectPoint(coords: [number, number]): [number, number] {
  const pt = projection(coords);
  return pt ? [pt[0], pt[1]] : [MAP_W / 2, MAP_H / 2];
}

/**
 * Generates a graceful quadratic Bezier curve between two projected points.
 * Flights arch higher than rail/road legs so overlapping corridors stay readable.
 */
function buildArcPath(
  from: [number, number],
  to: [number, number],
  mode: TransportMode,
  archFlip = 1,
): string {
  const [x1, y1] = projectPoint(from);
  const [x2, y2] = projectPoint(to);
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.hypot(dx, dy);
  if (dist < 0.5) return `M ${x1} ${y1} L ${x2} ${y2}`;

  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  // Perpendicular vector pointing generally "upward" (northward) for clean arches
  let nx = -dy / dist;
  let ny = dx / dist;
  if (ny > 0) {
    nx = -nx;
    ny = -ny;
  }

  const curvature =
    mode === "flight"
      ? Math.min(dist * 0.22, 130)
      : mode === "road"
        ? Math.min(dist * 0.14, 24)
        : Math.min(dist * 0.12, 34);

  const cx = mx + nx * curvature * archFlip;
  const cy = my + ny * curvature * archFlip;
  return `M ${x1.toFixed(1)} ${y1.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`;
}

/* ------------------------------------------------------------------ */
/*  Camera Presets & Label Placement                                  */
/* ------------------------------------------------------------------ */

interface CameraState {
  x: number;
  y: number;
  zoom: number;
}

type PresetId = "overview" | "alps" | "morocco" | "transatlantic";

const CAMERA_PRESETS: Record<
  PresetId,
  { label: string; camera: CameraState }
> = {
  overview: {
    label: "Europe & Morocco",
    camera: { x: MAP_W / 2, y: MAP_H / 2, zoom: 1.0 },
  },
  alps: {
    label: "Central & Alps",
    camera: { x: 525, y: 245, zoom: 2.85 },
  },
  morocco: {
    label: "Morocco",
    camera: { x: 255, y: 575, zoom: 3.1 },
  },
  transatlantic: {
    label: "Transatlantic",
    camera: { x: -115, y: 285, zoom: 0.48 },
  },
};

const TRANSATLANTIC_LABELED = new Set<string>([
  "stuttgart",
  "paris",
  "marrakesh",
]);

const DENSE_SUB_STOPS = new Set<string>([
  "esslingen",
  "worgl",
  "ortisei",
  "lago-di-carezza",
  "lake-como",
  "lugano",
  "hallstatt",
]);

const ALWAYS_LABELED = new Set<string>([
  "stuttgart",
  "barcelona",
  "paris",
  "amsterdam",
  "berlin",
  "prague",
  "budapest",
  "vienna",
  "dubrovnik",
  "milan",
  "lauterbrunnen",
  "lake-bled",
  "agadir",
  "marrakesh",
  "merzouga",
  "brussels",
  "munich",
  "bolzano",
]);

const MEDIUM_ZOOM_LABELED = new Set<string>([
  "heidelberg",
  "ulm",
  "basel",
  "zurich",
  "lugano",
  "luxembourg",
  "salzburg",
  "hallstatt",
  "innsbruck",
  "vaduz",
  "bratislava",
  "lake-como",
  "oberstdorf",
]);

/** Fine-tuned label offsets so nearby European cities never overlap. */
const LABEL_OFFSETS: Record<
  string,
  { dx: number; dy: number; anchor: "start" | "middle" | "end" }
> = {
  stuttgart: { dx: 9, dy: -11, anchor: "start" },
  esslingen: { dx: 10, dy: 5, anchor: "start" },
  heidelberg: { dx: -10, dy: -7, anchor: "end" },
  munich: { dx: 9, dy: -7, anchor: "start" },
  ulm: { dx: 9, dy: 5, anchor: "start" },
  oberstdorf: { dx: -10, dy: 5, anchor: "end" },
  basel: { dx: -10, dy: 3, anchor: "end" },
  zurich: { dx: 9, dy: -6, anchor: "start" },
  lauterbrunnen: { dx: -11, dy: 4, anchor: "end" },
  milan: { dx: -10, dy: 11, anchor: "end" },
  "lake-como": { dx: 10, dy: -5, anchor: "start" },
  lugano: { dx: -10, dy: 3, anchor: "end" },
  vienna: { dx: 4, dy: -11, anchor: "start" },
  bratislava: { dx: 10, dy: 7, anchor: "start" },
  budapest: { dx: 9, dy: 4, anchor: "start" },
  salzburg: { dx: 0, dy: -10, anchor: "middle" },
  hallstatt: { dx: 10, dy: 6, anchor: "start" },
  innsbruck: { dx: -10, dy: 4, anchor: "end" },
  vaduz: { dx: -10, dy: 5, anchor: "end" },
  worgl: { dx: 10, dy: -5, anchor: "start" },
  bolzano: { dx: 0, dy: 14, anchor: "middle" },
  ortisei: { dx: 10, dy: -5, anchor: "start" },
  "lago-di-carezza": { dx: 10, dy: 9, anchor: "start" },
  "lake-bled": { dx: 10, dy: 4, anchor: "start" },
  dubrovnik: { dx: 0, dy: -10, anchor: "middle" },
  agadir: { dx: -9, dy: 4, anchor: "end" },
  marrakesh: { dx: 0, dy: -10, anchor: "middle" },
  merzouga: { dx: 9, dy: 4, anchor: "start" },
};

const BOOKEND_LABEL_OFFSETS: Record<
  string,
  { dx: number; dy: number; anchor: "start" | "middle" | "end" }
> = {
  ottawa: { dx: -8, dy: -10, anchor: "end" },
  montreal: { dx: 8, dy: 13, anchor: "start" },
  frankfurt: { dx: -8, dy: -9, anchor: "end" },
  geneva: { dx: -8, dy: 11, anchor: "end" },
};

type RouteMode = "selected" | "all" | "chronological" | "pins";
type SidebarTab = "stops" | "trips" | "bookends";

/* ------------------------------------------------------------------ */
/*  Pre-calculated Stats                                              */
/* ------------------------------------------------------------------ */

const TOTAL_TERM_KM = (() => {
  let km = 0;
  for (const trip of TRIPS) {
    for (const leg of trip.legs) {
      km += haversineKm(leg.from, leg.to);
    }
    if (trip.isRoundTripSingleLeg && trip.legs.length === 1) {
      km += haversineKm(trip.legs[0].from, trip.legs[0].to);
    }
  }
  return Math.round(km / 100) * 100;
})();

const TRANSATLANTIC_KM = (() => {
  let km = 0;
  for (const leg of [...OUTBOUND_LEGS, ...RETURN_LEGS]) {
    km += haversineKm(leg.from, leg.to);
  }
  return Math.round(km / 100) * 100;
})();

const COUNTRY_STOP_COUNTS: Record<string, number> = (() => {
  const counts: Record<string, number> = {};
  for (const s of STOPS) {
    counts[s.countryIso] = (counts[s.countryIso] ?? 0) + 1;
  }
  // Oberstdorf straddles Germany/Austria (Fellhorn & Kanzelwand)
  counts["040"] = (counts["040"] ?? 0) + 1;
  return counts;
})();

const FLAG_BY_ISO: Record<string, string> = Object.fromEntries(
  VISITED_COUNTRY_LIST.map((c) => [c.iso, c.flag]),
);

function ModeBadge({ mode }: { mode: TransportMode }) {
  if (mode === "flight") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-rsf-orange/15 px-2 py-0.5 text-xs font-medium text-rsf-orange">
        <Plane size={12} /> Flight
      </span>
    );
  }
  if (mode === "road") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-med-turquoise/15 px-2 py-0.5 text-xs font-medium text-med-navy">
        <Car size={12} /> Road / Alpine
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-ob-3/15 px-2 py-0.5 text-xs font-medium text-ob-2">
      <Train size={12} /> Eurail
    </span>
  );
}

/* ------------------------------------------------------------------ */
/*  Main Component                                                    */
/* ------------------------------------------------------------------ */

export default function EuropeTravelMap() {
  const [selectedStopId, setSelectedStopId] = useState<string>("stuttgart");
  const [hoveredStopId, setHoveredStopId] = useState<string | null>(null);
  const [hoveredCountry, setHoveredCountry] = useState<{
    name: string;
    visited: boolean;
  } | null>(null);

  const [routeMode, setRouteMode] = useState<RouteMode>("selected");
  const [showBookends, setShowBookends] = useState<boolean>(false);
  const [hideBriefStops, setHideBriefStops] = useState<boolean>(false);
  const [countryFilterIso, setCountryFilterIso] = useState<string | null>(null);
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>("stops");

  // Camera pan/zoom state
  const [camera, setCamera] = useState<CameraState>(
    CAMERA_PRESETS.overview.camera,
  );
  const [activePreset, setActivePreset] = useState<PresetId | null>("overview");
  const [isDragging, setIsDragging] = useState(false);
  const dragOrigin = useRef<{
    clientX: number;
    clientY: number;
    camX: number;
    camY: number;
  } | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  // Journey replay playback state
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<1 | 2>(1);

  const selectedStop = useMemo(
    () => STOPS.find((s) => s.id === selectedStopId) ?? STOPS[0],
    [selectedStopId],
  );

  const hoveredStop = useMemo(
    () => (hoveredStopId ? STOPS.find((s) => s.id === hoveredStopId) ?? null : null),
    [hoveredStopId],
  );

  const activeTrip: TravelTrip | undefined = useMemo(() => {
    const target = hoveredStop ?? selectedStop;
    return getTripById(target.tripId);
  }, [hoveredStop, selectedStop]);

  const selectedTrip: TravelTrip | undefined = useMemo(
    () => getTripById(selectedStop.tripId),
    [selectedStop],
  );

  const selectedTripStops = useMemo(
    () => (selectedTrip ? getStopsForTrip(selectedTrip.id) : []),
    [selectedTrip],
  );

  const visibleStops = useMemo(() => {
    return STOPS.filter((s) => {
      if (hideBriefStops && s.isBrief) return false;
      return true;
    });
  }, [hideBriefStops]);

  const filteredSidebarStops = useMemo(() => {
    return visibleStops.filter((s) => {
      if (!countryFilterIso) return true;
      if (countryFilterIso === "040" && s.id === "oberstdorf") return true;
      return s.countryIso === countryFilterIso;
    });
  }, [visibleStops, countryFilterIso]);

  // Playback timer: advances Stop 1 -> 34 chronologically
  useEffect(() => {
    if (!isPlaying) return;
    const delayMs = playbackSpeed === 2 ? 750 : 1450;
    const timer = window.setInterval(() => {
      setSelectedStopId((currentId) => {
        const idx = STOPS.findIndex((s) => s.id === currentId);
        const nextIdx = idx + 1;
        if (nextIdx >= STOPS.length) {
          setIsPlaying(false);
          return STOPS[STOPS.length - 1].id;
        }
        const nextStop = STOPS[nextIdx];
        // Smoothly glide camera down to Morocco when entering stops 32-34
        if (nextStop.countryIso === "504") {
          setCamera(CAMERA_PRESETS.morocco.camera);
          setActivePreset("morocco");
        } else if (idx === 0 || STOPS[idx].countryIso === "504") {
          setCamera(CAMERA_PRESETS.overview.camera);
          setActivePreset("overview");
        }
        return nextStop.id;
      });
    }, delayMs);
    return () => window.clearInterval(timer);
  }, [isPlaying, playbackSpeed]);

  /* ---------------- Camera Helpers ---------------- */

  function applyPreset(id: PresetId) {
    setIsPlaying(false);
    setActivePreset(id);
    setCamera(CAMERA_PRESETS[id].camera);
    setShowBookends(id === "transatlantic");
  }

  function zoomBy(factor: number) {
    setActivePreset(null);
    setCamera((prev) => ({
      ...prev,
      zoom: Math.min(7.5, Math.max(0.42, prev.zoom * factor)),
    }));
  }

  function focusOnStop(stop: TravelStop, shouldZoomIfDense = false) {
    setIsPlaying(false);
    setSelectedStopId(stop.id);
    if (stop.countryIso === "504" && camera.zoom > 1.8 && camera.y < 420) {
      setCamera(CAMERA_PRESETS.morocco.camera);
      setActivePreset("morocco");
      return;
    }
    if (shouldZoomIfDense) {
      const [px, py] = projectPoint(stop.coords);
      const isDenseCluster =
        !ALWAYS_LABELED.has(stop.id) ||
        stop.tripId === "dolomites" ||
        stop.tripId === "austria-alps";
      const targetZoom = isDenseCluster
        ? Math.max(camera.zoom, 3.2)
        : Math.max(camera.zoom, 1.35);
      setActivePreset(null);
      setCamera({ x: px, y: py, zoom: Math.min(targetZoom, 5.5) });
    }
  }

  function focusOnTrip(trip: TravelTrip) {
    setIsPlaying(false);
    const stops = getStopsForTrip(trip.id);
    if (stops.length > 0) {
      setSelectedStopId(stops[0].id);
    }
    if (routeMode === "pins") {
      setRouteMode("selected");
    }
    if (trip.id === "morocco") {
      setCamera(CAMERA_PRESETS.morocco.camera);
      setActivePreset("morocco");
    } else if (
      trip.id === "dolomites" ||
      trip.id === "austria-alps" ||
      trip.id === "swiss-alps" ||
      trip.id === "oberstdorf-ulm" ||
      trip.id === "esslingen"
    ) {
      // Frame the trip's bounding midpoint smoothly
      const pts = [
        projectPoint(STUTTGART_COORDS),
        ...stops.map((s) => projectPoint(s.coords)),
      ];
      const avgX = pts.reduce((acc, p) => acc + p[0], 0) / pts.length;
      const avgY = pts.reduce((acc, p) => acc + p[1], 0) / pts.length;
      setActivePreset(null);
      setCamera({ x: avgX, y: avgY, zoom: trip.id === "esslingen" ? 4.2 : 2.35 });
    } else if (activePreset === "transatlantic" || activePreset === "morocco") {
      setCamera(CAMERA_PRESETS.overview.camera);
      setActivePreset("overview");
    }
  }

  function handlePointerDown(e: React.PointerEvent<SVGSVGElement>) {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement;
    if (target.closest("[data-map-interactive='true']")) return;
    setIsDragging(true);
    setActivePreset(null);
    dragOrigin.current = {
      clientX: e.clientX,
      clientY: e.clientY,
      camX: camera.x,
      camY: camera.y,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function handlePointerMove(e: React.PointerEvent<SVGSVGElement>) {
    if (!isDragging || !dragOrigin.current || !svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    const scaleX = MAP_W / rect.width;
    const scaleY = MAP_H / rect.height;
    const dx = ((e.clientX - dragOrigin.current.clientX) * scaleX) / camera.zoom;
    const dy = ((e.clientY - dragOrigin.current.clientY) * scaleY) / camera.zoom;
    setCamera((prev) => ({
      ...prev,
      x: Math.max(-1000, Math.min(1150, dragOrigin.current!.camX - dx)),
      y: Math.max(-50, Math.min(820, dragOrigin.current!.camY - dy)),
    }));
  }

  function handlePointerUp(e: React.PointerEvent<SVGSVGElement>) {
    if (!isDragging) return;
    setIsDragging(false);
    dragOrigin.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  }

  function handleWheel(e: React.WheelEvent<SVGSVGElement>) {
    // Only capture pinch-to-zoom / Ctrl+wheel so normal page scrolling never traps users
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.15 : 0.87;
    zoomBy(factor);
  }

  function stepStop(delta: number) {
    setIsPlaying(false);
    const idx = STOPS.findIndex((s) => s.id === selectedStopId);
    const nextIdx = Math.max(0, Math.min(STOPS.length - 1, idx + delta));
    const next = STOPS[nextIdx];
    setSelectedStopId(next.id);
    if (next.countryIso === "504") {
      setCamera(CAMERA_PRESETS.morocco.camera);
      setActivePreset("morocco");
    } else if (activePreset === "morocco" || activePreset === "transatlantic") {
      setCamera(CAMERA_PRESETS.overview.camera);
      setActivePreset("overview");
    }
  }

  function togglePlayback() {
    if (isPlaying) {
      setIsPlaying(false);
      return;
    }
    // If at the final stop, restart from Stop #1
    if (selectedStop.order === STOPS.length) {
      setSelectedStopId(STOPS[0].id);
      setCamera(CAMERA_PRESETS.overview.camera);
      setActivePreset("overview");
    }
    if (routeMode === "pins") {
      setRouteMode("chronological");
    }
    setIsPlaying(true);
  }

  /* ---------------- Derived Route Geometry ---------------- */

  // Chronological 1 -> 34 trail segments
  const chronologicalSegments = useMemo(() => {
    const segs: {
      key: string;
      fromOrder: number;
      toOrder: number;
      d: string;
      mode: TransportMode;
    }[] = [];
    for (let i = 0; i < STOPS.length - 1; i++) {
      const a = STOPS[i];
      const b = STOPS[i + 1];
      const km = haversineKm(a.coords, b.coords);
      const mode: TransportMode =
        b.mode === "flight" || km > 1350 ? "flight" : b.mode;
      segs.push({
        key: `${a.id}-${b.id}`,
        fromOrder: a.order,
        toOrder: b.order,
        d: buildArcPath(a.coords, b.coords, mode),
        mode,
      });
    }
    return segs;
  }, []);

  // Inverse scale keeps pins, strokes, and typography crisp at any zoom level
  const invScale = 1 / Math.pow(camera.zoom, 0.72);
  const strokeScale = 1 / Math.pow(camera.zoom, 0.8);

  const activeTripStopIds = useMemo(() => {
    if (!activeTrip) return new Set<string>();
    return new Set(getStopsForTrip(activeTrip.id).map((s) => s.id));
  }, [activeTrip]);

  const activeAlbumSlug =
    selectedStop.photoAlbumSlug ?? selectedTrip?.photoAlbumSlug;
  const activeAlbumTitle =
    selectedStop.photoAlbumTitle ?? selectedTrip?.photoAlbumTitle;

  return (
    <div className="space-y-5 w-full max-w-full overflow-x-clip">
      {/* Intro + Key Term Stats */}
      <div className="tile-sand">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl min-w-0">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-rsf-orange/15 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-rsf-orange mb-2">
              <Compass size={13} /> Jan – Apr 2026 · 4-Month Europe Term
            </div>
            <p className="text-sm sm:text-base text-slate-700 leading-relaxed">
              Four months living and working in <strong>Stuttgart</strong> with
              a 3-month continuous Eurail pass, escaping every weekend across
              Central Europe, the Alps, and the Adriatic before wrapping up with
              a week in Morocco and flying home to Ottawa.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 shrink-0 w-full lg:w-auto">
            <StatPill
              value={String(STOPS.length)}
              label="Destinations"
              accent="text-ob-2"
            />
            <StatPill
              value={String(VISITED_COUNTRY_LIST.length)}
              label="Countries"
              accent="text-rsf-orange"
            />
            <StatPill
              value={`${(TOTAL_TERM_KM / 1000).toFixed(1)}k km`}
              label="In-Term Travel"
              accent="text-ob-3"
            />
            <StatPill
              value="3 Mo."
              label="Eurail Pass"
              accent="text-med-navy"
            />
          </div>
        </div>
      </div>

      {/* Main Workspace: Interactive Map (Left) + Explorer Panel (Right) */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.65fr)_minmax(310px,1fr)] items-start">
        {/* LEFT COLUMN: Map Canvas + Controls + Replay Bar */}
        <div className="space-y-3 min-w-0">
          {/* Route Mode & Filter Toolbar */}
          <div className="rounded-xl bg-med-sand/85 border border-ob-7/60 p-3 flex flex-wrap items-center justify-between gap-2.5 shadow-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-500 mr-1 flex items-center gap-1">
                <Route size={13} /> Lines:
              </span>
              {(
                [
                  { id: "selected", label: "Selected Trip" },
                  { id: "all", label: "All Trips" },
                  { id: "chronological", label: `1 → ${STOPS.length} Trail` },
                  { id: "pins", label: "Pins Only" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setRouteMode(opt.id)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                    routeMode === opt.id
                      ? "bg-ob-2 text-white shadow-xs"
                      : "bg-white/80 text-slate-700 hover:bg-ob-9 hover:text-ob-1 border border-slate-200"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  const next = !showBookends;
                  setShowBookends(next);
                  if (next && activePreset !== "transatlantic") {
                    setCamera(CAMERA_PRESETS.transatlantic.camera);
                    setActivePreset("transatlantic");
                  } else if (!next && activePreset === "transatlantic") {
                    setCamera(CAMERA_PRESETS.overview.camera);
                    setActivePreset("overview");
                  }
                }}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                  showBookends
                    ? "bg-rsf-orange text-white shadow-xs"
                    : "bg-white/80 text-slate-700 hover:bg-rsf-yellow/25 border border-slate-200"
                }`}
                title="Show Ottawa ↔ Europe arrival & return flights"
              >
                <Plane size={12} />
                Ottawa Flights
              </button>

              <button
                type="button"
                onClick={() => setHideBriefStops((v) => !v)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                  hideBriefStops
                    ? "bg-ob-4 text-white shadow-xs"
                    : "bg-white/80 text-slate-700 hover:bg-ob-9 border border-slate-200"
                }`}
                title="Toggle brief stopovers (Basel, Ulm, Lugano, Zurich, Wörgl)"
              >
                {hideBriefStops ? <EyeOff size={12} /> : <Eye size={12} />}
                {hideBriefStops ? "Brief Hidden" : "Brief Stops"}
              </button>
            </div>
          </div>

          {/* Interactive SVG Map Frame */}
          <div className="relative w-full rounded-2xl overflow-hidden border-2 border-ob-4/40 shadow-md bg-[#9edef2] select-none">
            {/* Floating Camera View Presets (Top Left) */}
            <div className="absolute top-2 left-2 sm:top-3 sm:left-3 z-10 flex flex-wrap gap-1 sm:gap-1.5 max-w-[calc(100%-3.5rem)]">
              {(Object.keys(CAMERA_PRESETS) as PresetId[]).map((pid) => (
                <button
                  key={pid}
                  type="button"
                  onClick={() => applyPreset(pid)}
                  className={`px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-full text-[10px] sm:text-[11px] font-semibold backdrop-blur-md transition-all cursor-pointer shadow-xs ${
                    activePreset === pid
                      ? "bg-ob-1 text-white"
                      : "bg-white/85 text-ob-1 hover:bg-white border border-ob-6/40"
                  }`}
                >
                  {CAMERA_PRESETS[pid].label}
                </button>
              ))}
            </div>

            {/* Zoom Controls (Top Right) */}
            <div className="absolute top-2 right-2 sm:top-3 sm:right-3 z-10 flex flex-col gap-1 bg-white/90 backdrop-blur-md rounded-xl p-1 shadow-sm border border-ob-6/40">
              <button
                type="button"
                onClick={() => zoomBy(1.45)}
                aria-label="Zoom in"
                className="p-1.5 rounded-lg text-ob-1 hover:bg-ob-9 transition-colors cursor-pointer"
              >
                <ZoomIn size={16} />
              </button>
              <button
                type="button"
                onClick={() => zoomBy(0.7)}
                aria-label="Zoom out"
                className="p-1.5 rounded-lg text-ob-1 hover:bg-ob-9 transition-colors cursor-pointer"
              >
                <ZoomOut size={16} />
              </button>
              <button
                type="button"
                onClick={() => applyPreset("overview")}
                aria-label="Reset map view"
                className="p-1.5 rounded-lg text-ob-1 hover:bg-ob-9 transition-colors cursor-pointer border-t border-slate-200"
              >
                <RotateCcw size={15} />
              </button>
            </div>

            {/* Hover Country / Active Filter Floating Pill (Bottom Left) */}
            <div className="absolute bottom-3 left-3 z-10 flex flex-wrap items-center gap-2 pointer-events-none">
              {hoveredCountry && (
                <div className="rounded-full bg-ob-1/90 text-white px-3 py-1 text-xs font-medium shadow-sm backdrop-blur-sm">
                  {hoveredCountry.name}
                  {hoveredCountry.visited && (
                    <span className="ml-1.5 text-rsf-yellow">· Visited</span>
                  )}
                </div>
              )}
              {countryFilterIso && (
                <button
                  type="button"
                  onClick={() => setCountryFilterIso(null)}
                  className="pointer-events-auto inline-flex items-center gap-1 rounded-full bg-rsf-orange text-white px-3 py-1 text-xs font-semibold shadow-sm hover:bg-rsf-orange/90 cursor-pointer"
                >
                  Filter:{" "}
                  {VISITED_COUNTRY_LIST.find((c) => c.iso === countryFilterIso)
                    ?.name ?? ""}
                  <X size={12} />
                </button>
              )}
            </div>

            {/* Compact Legend (Bottom Right) */}
            <div className="absolute bottom-3 right-3 z-10 hidden sm:flex items-center gap-3 rounded-full bg-white/85 backdrop-blur-md px-3 py-1 text-[11px] font-medium text-slate-700 shadow-xs border border-ob-6/30">
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-rsf-orange inline-block ring-2 ring-rsf-yellow/60" />
                Home Base
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-4 h-0.5 bg-ob-2 inline-block rounded-full" />
                Eurail
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-4 border-t-2 border-dashed border-rsf-orange inline-block" />
                Flight
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full border-2 border-ob-2 bg-white inline-block" />
                Brief Stop
              </span>
            </div>

            {/* Main Interactive SVG */}
            <svg
              ref={svgRef}
              viewBox={`0 0 ${MAP_W} ${MAP_H}`}
              className={`w-full max-w-full h-auto block aspect-[960/660] ${
                camera.zoom > 1.05 ? "touch-none" : "touch-pan-y"
              } ${isDragging ? "cursor-grabbing" : "cursor-grab"}`}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              onWheel={handleWheel}
              onDoubleClick={() => zoomBy(1.55)}
              role="img"
              aria-label="Interactive travel map of Dylan Finlay's 2026 Europe and Morocco travels"
            >
              <defs>
                <linearGradient
                  id="ocean-bg"
                  x1="0%"
                  y1="0%"
                  x2="100%"
                  y2="100%"
                >
                  <stop offset="0%" stopColor="#bcebf8" />
                  <stop offset="55%" stopColor="#90def0" />
                  <stop offset="100%" stopColor="#77c9d4" />
                </linearGradient>

                <linearGradient
                  id="chrono-trail"
                  x1="0%"
                  y1="0%"
                  x2="100%"
                  y2="100%"
                >
                  <stop offset="0%" stopColor="#023e8a" />
                  <stop offset="50%" stopColor="#0096c7" />
                  <stop offset="100%" stopColor="#fb8500" />
                </linearGradient>

                <filter id="pin-shadow" x="-40%" y="-40%" width="180%" height="180%">
                  <feDropShadow
                    dx="0"
                    dy="1.5"
                    stdDeviation="1.5"
                    floodColor="#03045e"
                    floodOpacity="0.28"
                  />
                </filter>
              </defs>

              {/* Ocean Fill */}
              <rect width={MAP_W} height={MAP_H} fill="url(#ocean-bg)" />

              {/* Camera Group (Smoothly Animated Except While Dragging) */}
              <g
                style={{
                  transform: `translate(${MAP_W / 2}px, ${MAP_H / 2}px) scale(${camera.zoom}) translate(${-camera.x}px, ${-camera.y}px)`,
                  transition: isDragging
                    ? "none"
                    : "transform 480ms cubic-bezier(0.22, 1, 0.36, 1)",
                }}
              >
                {/* Lat/Lon Graticule */}
                <path
                  d={GRATICULE_PATH}
                  fill="none"
                  stroke="#023e8a"
                  strokeOpacity={0.09}
                  strokeWidth={0.7 * strokeScale}
                />

                {/* Country Polygons */}
                <g>
                  {COUNTRIES.map((country) => {
                    const isFiltered =
                      countryFilterIso !== null &&
                      country.id === countryFilterIso;
                    const isHovered = hoveredCountry?.name === country.name;

                    let fill = "#f9f3e8"; // Unvisited warm cream
                    if (country.visited) {
                      fill = isFiltered
                        ? "#f7be6d"
                        : isHovered
                          ? "#f5cb8c"
                          : "#f2d4a7";
                    } else if (country.isHomeCountry && showBookends) {
                      fill = "#e8e3d5";
                    }

                    return (
                      <path
                        key={country.id}
                        d={country.d}
                        fill={fill}
                        stroke={country.visited ? "#7d99a6" : "#b8ccd4"}
                        strokeWidth={(country.visited ? 0.85 : 0.55) * strokeScale}
                        strokeLinejoin="round"
                        className="transition-colors duration-150"
                        onMouseEnter={() =>
                          setHoveredCountry({
                            name: country.name,
                            visited: country.visited,
                          })
                        }
                        onMouseLeave={() => setHoveredCountry(null)}
                        onClick={() => {
                          if (!country.visited) return;
                          setCountryFilterIso((prev) =>
                            prev === country.id ? null : country.id,
                          );
                        }}
                        style={{
                          cursor: country.visited ? "pointer" : "inherit",
                        }}
                      />
                    );
                  })}
                </g>

                {/* ROUTE LAYER 1: Bookend Transatlantic Flights (Optional) */}
                {showBookends && (
                  <g pointerEvents="none">
                    {OUTBOUND_LEGS.map((leg, i) => (
                      <path
                        key={`out-${i}`}
                        d={buildArcPath(leg.from, leg.to, leg.mode, 1)}
                        fill="none"
                        stroke="#0077b6"
                        strokeWidth={2.2 * strokeScale}
                        strokeDasharray={`${7 * strokeScale} ${5 * strokeScale}`}
                        strokeLinecap="round"
                        opacity={0.85}
                      />
                    ))}
                    {RETURN_LEGS.map((leg, i) => (
                      <path
                        key={`ret-${i}`}
                        d={buildArcPath(leg.from, leg.to, leg.mode, -1)}
                        fill="none"
                        stroke="#fb8500"
                        strokeWidth={2.2 * strokeScale}
                        strokeDasharray={`${7 * strokeScale} ${5 * strokeScale}`}
                        strokeLinecap="round"
                        opacity={0.9}
                      />
                    ))}
                  </g>
                )}

                {/* ROUTE LAYER 2: All Trips (Radial Web Mode) */}
                {routeMode === "all" && (
                  <g pointerEvents="none">
                    {TRIPS.map((trip) => {
                      const isActive = activeTrip?.id === trip.id;
                      return trip.legs.map((leg, idx) => (
                        <path
                          key={`all-${trip.id}-${idx}`}
                          d={buildArcPath(leg.from, leg.to, leg.mode)}
                          fill="none"
                          stroke={
                            leg.mode === "flight"
                              ? "#fb8500"
                              : isActive
                                ? trip.color
                                : "#023e8a"
                          }
                          strokeWidth={
                            (isActive ? 2.6 : 1.35) * strokeScale
                          }
                          strokeDasharray={
                            leg.mode === "flight"
                              ? `${6 * strokeScale} ${4.5 * strokeScale}`
                              : leg.mode === "road"
                                ? `${2.5 * strokeScale} ${3.5 * strokeScale}`
                                : undefined
                          }
                          strokeLinecap="round"
                          opacity={isActive ? 0.95 : 0.34}
                        />
                      ));
                    })}
                  </g>
                )}

                {/* ROUTE LAYER 3: Selected Trip Mode (Zero Clutter Default) */}
                {routeMode === "selected" && activeTrip && (
                  <g pointerEvents="none">
                    {/* Subtle ghost lines from Stuttgart for context */}
                    {activeTrip.legs.map((leg, idx) => {
                      const d = buildArcPath(leg.from, leg.to, leg.mode);
                      const strokeColor =
                        leg.mode === "flight"
                          ? "#fb8500"
                          : leg.mode === "road"
                            ? "#2a9d8f"
                            : "#023e8a";
                      return (
                        <g key={`sel-${activeTrip.id}-${idx}`}>
                          {/* Soft glow under-stroke */}
                          <path
                            d={d}
                            fill="none"
                            stroke="white"
                            strokeWidth={4.8 * strokeScale}
                            strokeLinecap="round"
                            opacity={0.55}
                          />
                          {/* Crisp route stroke */}
                          <path
                            d={d}
                            fill="none"
                            stroke={strokeColor}
                            strokeWidth={2.5 * strokeScale}
                            strokeDasharray={
                              leg.mode === "flight"
                                ? `${7 * strokeScale} ${5 * strokeScale}`
                                : leg.mode === "road"
                                  ? `${3 * strokeScale} ${4 * strokeScale}`
                                  : undefined
                            }
                            strokeLinecap="round"
                          />
                          {/* Animated directional flow overlay */}
                          <path
                            d={d}
                            fill="none"
                            stroke="#ffd500"
                            strokeWidth={1.6 * strokeScale}
                            strokeDasharray={`${4 * strokeScale} ${14 * strokeScale}`}
                            strokeLinecap="round"
                            className="travel-route-animated"
                            opacity={0.9}
                          />
                        </g>
                      );
                    })}
                  </g>
                )}

                {/* ROUTE LAYER 4: Chronological 1 -> 34 Trail */}
                {routeMode === "chronological" && (
                  <g pointerEvents="none">
                    {chronologicalSegments.map((seg) => {
                      const isCompleted = seg.toOrder <= selectedStop.order;
                      const isCurrentLeg = seg.toOrder === selectedStop.order;
                      return (
                        <path
                          key={`chrono-${seg.key}`}
                          d={seg.d}
                          fill="none"
                          stroke={
                            isCurrentLeg
                              ? "#fb8500"
                              : isCompleted
                                ? "url(#chrono-trail)"
                                : "#023e8a"
                          }
                          strokeWidth={
                            (isCurrentLeg ? 3.2 : isCompleted ? 2.0 : 1.1) *
                            strokeScale
                          }
                          strokeDasharray={
                            seg.mode === "flight"
                              ? `${6 * strokeScale} ${4 * strokeScale}`
                              : undefined
                          }
                          strokeLinecap="round"
                          opacity={isCurrentLeg ? 1 : isCompleted ? 0.78 : 0.16}
                        />
                      );
                    })}
                  </g>
                )}

                {/* BOOKEND HUBS (Ottawa, Montreal, Frankfurt, Geneva) */}
                {showBookends &&
                  BOOKEND_HUBS.map((hub) => {
                    const [hx, hy] = projectPoint(hub.coords);
                    const bOffset = BOOKEND_LABEL_OFFSETS[hub.id] ?? {
                      dx: 0,
                      dy: -10,
                      anchor: "middle" as const,
                    };
                    // Hide Frankfurt/Geneva labels when very zoomed out to keep Europe clean
                    const showHubLabel =
                      hub.role === "home" ||
                      hub.id === "montreal" ||
                      camera.zoom >= 0.9;
                    return (
                      <g
                        key={hub.id}
                        transform={`translate(${hx}, ${hy})`}
                        data-map-interactive="true"
                      >
                        <circle
                          r={(hub.role === "home" ? 6.5 : 4.2) * invScale}
                          fill={hub.role === "home" ? "#fb8500" : "#0077b6"}
                          stroke="white"
                          strokeWidth={1.8 * invScale}
                        />
                        {showHubLabel && (
                          <text
                            x={bOffset.dx * invScale}
                            y={bOffset.dy * invScale}
                            textAnchor={bOffset.anchor}
                            fontSize={10.5 * invScale}
                            fontWeight={700}
                            fill="#03045e"
                            stroke="white"
                            strokeWidth={3 * invScale}
                            paintOrder="stroke"
                          >
                            {hub.name}
                            {hub.role === "home" ? " (Home)" : ""}
                          </text>
                        )}
                      </g>
                    );
                  })}

                {/* DESTINATION PINS (Stops 1–34) */}
                <g>
                  {visibleStops.map((stop) => {
                    const [px, py] = projectPoint(stop.coords);
                    const isSelected = stop.id === selectedStopId;
                    const isHovered = stop.id === hoveredStopId;
                    const isInActiveTrip = activeTripStopIds.has(stop.id);
                    const isDimmedByCountry =
                      countryFilterIso !== null &&
                      stop.countryIso !== countryFilterIso &&
                      !(countryFilterIso === "040" && stop.id === "oberstdorf");

                    const baseRadius = stop.isHomeBase
                      ? 7.2
                      : isSelected || isHovered
                        ? 6.4
                        : stop.isBrief
                          ? 3.6
                          : 4.8;

                    const r = baseRadius * invScale;

                    const isTransatlanticZoom = camera.zoom < 0.72;
                    const showLabel = isTransatlanticZoom
                      ? isSelected ||
                        isHovered ||
                        TRANSATLANTIC_LABELED.has(stop.id)
                      : isSelected ||
                        isHovered ||
                        (routeMode === "selected" &&
                          isInActiveTrip &&
                          (!DENSE_SUB_STOPS.has(stop.id) ||
                            camera.zoom >= 2.0)) ||
                        ALWAYS_LABELED.has(stop.id) ||
                        (camera.zoom >= 1.9 &&
                          MEDIUM_ZOOM_LABELED.has(stop.id)) ||
                        camera.zoom >= 3.2;

                    const offset = LABEL_OFFSETS[stop.id] ?? {
                      dx: 0,
                      dy: -10,
                      anchor: "middle" as const,
                    };

                    const pinFill = stop.isHomeBase
                      ? "#fb8500"
                      : isSelected
                        ? "#fb8500"
                        : stop.isBrief
                          ? "#ffffff"
                          : isInActiveTrip && routeMode === "selected"
                            ? "#0077b6"
                            : "#023e8a";

                    return (
                      <g
                        key={stop.id}
                        transform={`translate(${px}, ${py})`}
                        data-map-interactive="true"
                        className="cursor-pointer outline-none focus:outline-none travel-pin-group"
                        opacity={isDimmedByCountry ? 0.25 : 1}
                        onMouseEnter={() => setHoveredStopId(stop.id)}
                        onMouseLeave={() => setHoveredStopId(null)}
                        onClick={(e) => {
                          e.stopPropagation();
                          focusOnStop(stop, false);
                        }}
                        role="button"
                        tabIndex={0}
                        aria-label={`Stop ${stop.order}: ${stop.name}, ${stop.country}`}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            focusOnStop(stop, false);
                          }
                        }}
                      >
                        {/* Subtle crisp expanding ring for Home Base or Selected Stop */}
                        {(stop.isHomeBase || isSelected) && (
                          <circle
                            r={r * 1.1}
                            fill="none"
                            stroke={stop.isHomeBase ? "#ffb703" : "#fb8500"}
                            strokeWidth={1.6 * invScale}
                            className="travel-home-beacon"
                            pointerEvents="none"
                          />
                        )}

                        {/* Clean static halo ring around the currently selected city */}
                        {isSelected && (
                          <circle
                            r={r + 2.8 * invScale}
                            fill="none"
                            stroke="#023e8a"
                            strokeWidth={1.35 * invScale}
                            strokeOpacity={0.85}
                            pointerEvents="none"
                          />
                        )}

                        {/* Generous invisible hit area */}
                        <circle r={Math.max(10 * invScale, r * 1.8)} fill="transparent" />

                        {/* Outer ring + dot */}
                        <circle
                          r={r}
                          fill={pinFill}
                          stroke={stop.isBrief && !isSelected ? "#023e8a" : "#ffffff"}
                          strokeWidth={(isSelected || stop.isHomeBase ? 2.2 : 1.6) * invScale}
                          filter="url(#pin-shadow)"
                        />

                        {/* Inner center star dot for Stuttgart */}
                        {stop.isHomeBase && (
                          <circle
                            r={2.2 * invScale}
                            fill="#ffffff"
                            pointerEvents="none"
                          />
                        )}

                        {/* Crisp haloed city label */}
                        {showLabel && !isDimmedByCountry && (
                          <text
                            x={offset.dx * invScale}
                            y={offset.dy * invScale}
                            textAnchor={offset.anchor}
                            fontSize={
                              (stop.isHomeBase || isSelected || isHovered
                                ? 11.5
                                : stop.isBrief
                                  ? 9.2
                                  : 10) * invScale
                            }
                            fontWeight={
                              stop.isHomeBase || isSelected || isHovered ? 700 : 600
                            }
                            fill={
                              stop.isHomeBase || isSelected
                                ? "#03045e"
                                : "#023047"
                            }
                            stroke="rgba(255,255,255,0.92)"
                            strokeWidth={3.2 * invScale}
                            paintOrder="stroke"
                            pointerEvents="none"
                          >
                            {stop.isHomeBase ? "★ Stuttgart" : stop.shortLabel}
                          </text>
                        )}
                      </g>
                    );
                  })}
                </g>
              </g>

              {/* Decorative Minimalist Compass Rose (Fixed in bottom-left sea corner) */}
              <g
                transform="translate(46, 592)"
                opacity={0.42}
                pointerEvents="none"
              >
                <circle
                  r={18}
                  fill="none"
                  stroke="#023e8a"
                  strokeWidth={1}
                  strokeDasharray="2 2"
                />
                <polygon points="0,-16 3.5,-3 0,-5 -3.5,-3" fill="#023e8a" />
                <polygon points="0,16 3,3 0,5 -3,3" fill="#0077b6" />
                <polygon points="-16,0 -3,-3 -5,0 -3,3" fill="#0077b6" />
                <polygon points="16,0 3,-3 5,0 3,3" fill="#0077b6" />
                <text
                  x={0}
                  y={-20}
                  textAnchor="middle"
                  fontSize={8.5}
                  fontWeight={700}
                  fill="#023e8a"
                >
                  N
                </text>
              </g>
            </svg>
          </div>

          {/* Journey Replay Scrubber Bar */}
          <div className="rounded-xl bg-med-sand/85 border border-ob-7/60 px-3 sm:px-4 py-3 shadow-xs">
            <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={togglePlayback}
                  className="extra-action-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-xs cursor-pointer"
                >
                  {isPlaying ? <Pause size={13} /> : <Play size={13} />}
                  {isPlaying ? "Pause" : "Replay Term"}
                </button>
                <button
                  type="button"
                  onClick={() => stepStop(-1)}
                  disabled={selectedStop.order <= 1}
                  aria-label="Previous destination"
                  className="p-1.5 rounded-lg bg-white border border-slate-200 text-ob-1 hover:bg-ob-9 disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft size={15} />
                </button>
                <button
                  type="button"
                  onClick={() => stepStop(1)}
                  disabled={selectedStop.order >= STOPS.length}
                  aria-label="Next destination"
                  className="p-1.5 rounded-lg bg-white border border-slate-200 text-ob-1 hover:bg-ob-9 disabled:opacity-40 cursor-pointer"
                >
                  <ChevronRight size={15} />
                </button>
                <button
                  type="button"
                  onClick={() => setPlaybackSpeed((s) => (s === 1 ? 2 : 1))}
                  className="px-2 py-1 rounded-lg bg-white border border-slate-200 text-[11px] font-semibold text-ob-2 hover:bg-ob-9 cursor-pointer"
                  title="Playback speed"
                >
                  {playbackSpeed}x
                </button>
              </div>

              <div className="flex-1 min-w-[140px] flex items-center gap-2.5">
                <input
                  type="range"
                  min={1}
                  max={STOPS.length}
                  value={selectedStop.order}
                  onChange={(e) => {
                    const order = Number(e.target.value);
                    const next = STOPS[order - 1];
                    if (next) focusOnStop(next, false);
                  }}
                  aria-label={`Scrub through chronological stops 1 to ${STOPS.length}`}
                  className="w-full accent-ob-2 cursor-pointer"
                />
                <span className="text-xs font-semibold text-ob-1 whitespace-nowrap tabular-nums">
                  #{selectedStop.order} / {STOPS.length}
                </span>
              </div>
            </div>
            <p className="mt-1.5 text-[11px] text-slate-500 flex items-center justify-between gap-2">
              <span>
                Tip: Drag to pan, double-click or use +/− to zoom, or click any
                shaded country to filter.
              </span>
              <span className="hidden sm:inline font-medium text-ob-2">
                {selectedStop.month}
              </span>
            </p>
          </div>
        </div>

        {/* RIGHT COLUMN: Spotlight Card + Interactive Stop/Trip/Bookends Explorer */}
        <div className="space-y-4 min-w-0">
          {/* Active Stop Spotlight Card */}
          <div className="rounded-2xl bg-med-sand/90 border border-rsf-orange/35 p-4 sm:p-5 shadow-sm">
            <div className="flex items-start justify-between gap-3 mb-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5 mb-1">
                  <span className="inline-flex items-center justify-center rounded-full bg-ob-1 text-white text-[11px] font-bold px-2 py-0.5 tabular-nums">
                    Stop #{selectedStop.order}
                  </span>
                  <span className="text-xs font-medium text-slate-600">
                    {FLAG_BY_ISO[selectedStop.countryIso] ?? ""}{" "}
                    {selectedStop.country}
                  </span>
                  {selectedStop.isHomeBase && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-rsf-orange/20 text-rsf-orange px-2 py-0.5 text-[11px] font-semibold">
                      <Home size={11} /> Home Base
                    </span>
                  )}
                  {selectedStop.isBrief && (
                    <span className="inline-flex items-center rounded-full bg-slate-200 text-slate-700 px-2 py-0.5 text-[11px] font-medium">
                      Brief Stop
                    </span>
                  )}
                </div>
                <h2 className="text-xl font-bold text-ob-1 leading-snug">
                  {selectedStop.name}
                </h2>
                {selectedStop.subtitle && (
                  <p className="text-xs font-medium text-ob-3 mt-0.5">
                    {selectedStop.subtitle}
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={() => focusOnStop(selectedStop, true)}
                className="shrink-0 p-2 rounded-lg bg-white/80 border border-slate-200 text-ob-2 hover:bg-ob-9 hover:text-ob-1 transition-colors cursor-pointer"
                title="Zoom to this destination"
                aria-label="Zoom to this destination"
              >
                <MapPin size={16} />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 mb-3">
              <ModeBadge mode={selectedStop.mode} />
              <span className="text-xs text-slate-500">
                {selectedStop.month}
              </span>
              {selectedStop.id !== "stuttgart" && (
                <span className="text-xs text-slate-500">
                  · ~
                  {Math.round(
                    haversineKm(STUTTGART_COORDS, selectedStop.coords),
                  ).toLocaleString()}{" "}
                  km from Stuttgart
                </span>
              )}
            </div>

            {selectedStop.note && (
              <p className="text-sm text-slate-700 leading-relaxed mb-3">
                {selectedStop.note}
              </p>
            )}

            {/* Trip Context Strip */}
            {selectedTrip && selectedTripStops.length > 1 && (
              <div className="rounded-xl bg-white/75 border border-ob-7/50 p-3 mb-3">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1.5">
                  Part of Trip: {selectedTrip.title}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {selectedTripStops.map((sibling) => (
                    <button
                      key={sibling.id}
                      type="button"
                      onClick={() => focusOnStop(sibling, false)}
                      className={`px-2 py-0.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                        sibling.id === selectedStop.id
                          ? "bg-ob-2 text-white"
                          : "bg-ob-9/70 text-ob-1 hover:bg-ob-8"
                      }`}
                    >
                      #{sibling.order} {sibling.shortLabel}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Direct link to matching photography album if one exists */}
            {activeAlbumSlug && (
              <Link
                href={`/photography/${activeAlbumSlug}`}
                className="inline-flex items-center gap-2 rounded-xl bg-ob-2 hover:bg-ob-1 text-white! px-3.5 py-2 text-xs font-semibold transition-colors shadow-xs"
              >
                <Camera size={14} />
                View {activeAlbumTitle ?? "Photo Album"}
                <ChevronRight size={14} />
              </Link>
            )}
          </div>

          {/* Switchable Sidebar Tabs: Stops (1-34) | Trips (19) | Bookends */}
          <div className="rounded-2xl bg-med-sand/80 border border-ob-7/60 overflow-hidden shadow-xs">
            <div className="grid grid-cols-3 border-b border-ob-7/60 bg-white/60">
              {(
                [
                  { id: "stops", label: `Stops (${filteredSidebarStops.length})` },
                  { id: "trips", label: `Trips (${TRIPS.length})` },
                  { id: "bookends", label: "Bookends" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setSidebarTab(tab.id);
                    if (tab.id === "bookends") {
                      setShowBookends(true);
                    }
                  }}
                  className={`py-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                    sidebarTab === tab.id
                      ? "bg-ob-2 text-white"
                      : "text-ob-1 hover:bg-ob-9/70"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* TAB 1: Ordered 1–34 Destinations */}
            {sidebarTab === "stops" && (
              <div className="max-h-[385px] overflow-y-auto divide-y divide-ob-7/40">
                {filteredSidebarStops.map((stop) => {
                  const isSelected = stop.id === selectedStopId;
                  return (
                    <button
                      key={stop.id}
                      type="button"
                      onClick={() => focusOnStop(stop, true)}
                      onMouseEnter={() => setHoveredStopId(stop.id)}
                      onMouseLeave={() => setHoveredStopId(null)}
                      className={`w-full text-left px-3.5 py-2.5 flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                        isSelected
                          ? "bg-ob-8/80"
                          : "hover:bg-white/75"
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0 tabular-nums ${
                            stop.isHomeBase
                              ? "bg-rsf-orange text-white"
                              : isSelected
                                ? "bg-ob-2 text-white"
                                : stop.isBrief
                                  ? "bg-white border border-ob-3 text-ob-2"
                                  : "bg-ob-9 text-ob-1"
                          }`}
                        >
                          {stop.order}
                        </span>
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-ob-1 truncate">
                            {stop.name}
                          </div>
                          <div className="text-[11px] text-slate-600 flex items-center gap-1.5">
                            <span>
                              {FLAG_BY_ISO[stop.countryIso] ?? ""} {stop.country}
                            </span>
                            {stop.isBrief && (
                              <span className="text-slate-400">· briefly</span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {stop.photoAlbumSlug && (
                          <Camera
                            size={13}
                            className="text-ob-3"
                            aria-label="Has photo album"
                          />
                        )}
                        <span className="text-[11px] text-slate-500 hidden sm:inline">
                          {stop.month.replace(" 2026", "")}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {/* TAB 2: Trips & Weekend Chapters */}
            {sidebarTab === "trips" && (
              <div className="max-h-[385px] overflow-y-auto divide-y divide-ob-7/40">
                {TRIPS.map((trip) => {
                  const isSelected = selectedTrip?.id === trip.id;
                  const tripStops = getStopsForTrip(trip.id);
                  return (
                    <button
                      key={trip.id}
                      type="button"
                      onClick={() => focusOnTrip(trip)}
                      className={`w-full text-left px-3.5 py-2.5 transition-colors cursor-pointer ${
                        isSelected ? "bg-ob-8/80" : "hover:bg-white/75"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-0.5">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: trip.color }}
                          />
                          <span className="text-sm font-semibold text-ob-1 truncate">
                            {trip.title}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {trip.photoAlbumSlug && (
                            <Camera size={13} className="text-ob-3" />
                          )}
                          <span className="text-[11px] text-slate-500">
                            {trip.month.replace(" 2026", "")}
                          </span>
                        </div>
                      </div>
                      <p className="text-xs text-slate-600 line-clamp-2 pl-4.5">
                        {trip.summary}
                      </p>
                      <div className="mt-1 pl-4.5 text-[11px] text-ob-3 font-medium">
                        {tripStops.map((s) => `#${s.order} ${s.shortLabel}`).join(" → ")}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {/* TAB 3: Outbound & Return Transatlantic Bookends */}
            {sidebarTab === "bookends" && (
              <div className="p-4 space-y-3.5 text-sm">
                <div className="rounded-xl bg-white/80 border border-ob-6/50 p-3.5">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-ob-3 mb-1.5">
                    <Plane size={13} /> Outbound · Early Jan 2026
                  </div>
                  <p className="font-semibold text-ob-1 text-sm mb-1">
                    Ottawa → Paris → Frankfurt → Stuttgart
                  </p>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Flew transatlantic from Ottawa via Paris to Frankfurt, then
                    took the train south to Stuttgart to move in for the 4-month
                    term.
                  </p>
                </div>

                <div className="rounded-xl bg-white/80 border border-rsf-orange/40 p-3.5">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-rsf-orange mb-1.5">
                    <Sparkles size={13} /> Finale & Return · Late Apr 2026
                  </div>
                  <p className="font-semibold text-ob-1 text-sm mb-1">
                    Merzouga → Marrakesh → Geneva → Stuttgart → Zurich →
                    Montreal → Ottawa
                  </p>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Returned from the Sahara to Marrakesh for one extra night,
                    flew to Geneva, trained all the way back to Stuttgart to
                    pack and grab one final night of sleep, then flew home via
                    Zurich and Montreal.
                  </p>
                </div>

                <div className="flex items-center justify-between text-xs text-slate-600 pt-1">
                  <span>
                    Transatlantic bookends:{" "}
                    <strong>~{TRANSATLANTIC_KM.toLocaleString()} km</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => applyPreset("transatlantic")}
                    className="extra-action-btn px-3 py-1.5 text-xs inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Globe size={13} /> Frame Atlantic
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Countries Strip: 16 Countries Visited */}
      <div className="tile-light-blue">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h2 className="text-xl md:text-2xl font-semibold border-b-4 border-rsf-orange inline-block">
            Countries Visited · {VISITED_COUNTRY_LIST.length}
          </h2>
          {countryFilterIso ? (
            <button
              type="button"
              onClick={() => setCountryFilterIso(null)}
              className="text-xs font-semibold text-ob-1 bg-white/85 hover:bg-white px-2.5 py-1 rounded-full cursor-pointer"
            >
              Clear filter ×
            </button>
          ) : (
            <span className="text-xs font-medium text-ob-1/80">
              Click a country to filter stops
            </span>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          {VISITED_COUNTRY_LIST.map((country) => {
            const count = COUNTRY_STOP_COUNTS[country.iso] ?? 0;
            const isSelected = countryFilterIso === country.iso;
            return (
              <button
                key={country.iso}
                type="button"
                onClick={() =>
                  setCountryFilterIso((prev) =>
                    prev === country.iso ? null : country.iso,
                  )
                }
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                  isSelected
                    ? "bg-rsf-orange text-white shadow-sm scale-[1.03]"
                    : "bg-med-sand/90 text-ob-1 hover:bg-white shadow-xs"
                }`}
              >
                <span aria-hidden="true">{country.flag}</span>
                <span>{country.name}</span>
                <span
                  className={`rounded-full px-1.5 py-0.2 text-[10px] tabular-nums ${
                    isSelected
                      ? "bg-white/25 text-white"
                      : "bg-ob-8/70 text-ob-2"
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function StatPill({
  value,
  label,
  accent,
}: {
  value: string;
  label: string;
  accent: string;
}) {
  return (
    <div className="rounded-xl bg-white/80 border border-ob-7/50 px-3 py-2 text-center shadow-2xs">
      <div className={`text-lg font-bold leading-tight tabular-nums ${accent}`}>
        {value}
      </div>
      <div className="text-[11px] font-medium text-slate-600 mt-0.5">
        {label}
      </div>
    </div>
  );
}
