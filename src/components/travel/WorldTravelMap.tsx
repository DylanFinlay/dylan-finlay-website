"use client";

import {
  MICROSTATE_COUNTRIES,
  TOTAL_WORLD_COUNTRIES,
  TRAVEL_REGIONS,
  VISITED_BY_ISO,
  VISITED_COUNTRIES,
  getCountriesByRegion,
  type VisitedCountry,
} from "@/content/travel/world-travels";
import { geoGraticule10, geoNaturalEarth1, geoPath } from "d3-geo";
import type {
  Feature,
  FeatureCollection,
  Geometry,
  MultiPolygon,
} from "geojson";
import {
  ArrowRight,
  Compass,
  Globe,
  MapPin,
  RotateCcw,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import { feature } from "topojson-client";
import type { GeometryCollection, Topology } from "topojson-specification";
import worldAtlasRaw from "world-atlas/countries-110m.json";

/* ------------------------------------------------------------------ */
/*  Static World Geometry (computed once at module load)              */
/* ------------------------------------------------------------------ */

const MAP_W = 960;
const MAP_H = 500;
const MIN_ZOOM = 1;
const MAX_ZOOM = 6.5;

type WorldTopology = Topology<{
  countries: GeometryCollection<{ name: string }>;
}>;

interface RenderedCountry {
  key: string;
  id: string;
  name: string;
  d: string;
  visited: boolean;
}

const worldAtlas = worldAtlasRaw as unknown as WorldTopology;

const rawFeatureCollection = feature(
  worldAtlas,
  worldAtlas.objects.countries,
) as unknown as FeatureCollection<Geometry, { name: string }>;

// Exclude Antarctica so inhabited continents fill the frame cleanly.
const worldFeatures = rawFeatureCollection.features.filter(
  (f) => String(f.id) !== "010",
);

const projection = geoNaturalEarth1().fitExtent(
  [
    [14, 14],
    [MAP_W - 14, MAP_H - 14],
  ],
  {
    type: "FeatureCollection",
    features: worldFeatures,
  },
);

const pathGenerator = geoPath(projection);
const GRATICULE_PATH = pathGenerator(geoGraticule10()) ?? "";
const SPHERE_PATH = pathGenerator({ type: "Sphere" }) ?? "";

function buildRenderedCountries(): RenderedCountry[] {
  const results: RenderedCountry[] = [];

  for (const f of worldFeatures) {
    const id = String(f.id ?? f.properties?.name ?? "");
    const rawName = f.properties?.name ?? id;

    // Split French Guiana (South America) away from Metropolitan France so South
    // America does not highlight when only mainland France was visited.
    if (id === "250" && f.geometry.type === "MultiPolygon") {
      const mp = f.geometry as MultiPolygon;
      const europePolys: MultiPolygon["coordinates"] = [];
      const guianaPolys: MultiPolygon["coordinates"] = [];

      for (const poly of mp.coordinates) {
        const ring = poly[0];
        const avgLon =
          ring.reduce((sum, pt) => sum + pt[0], 0) / Math.max(1, ring.length);
        if (avgLon < -20) {
          guianaPolys.push(poly);
        } else {
          europePolys.push(poly);
        }
      }

      if (guianaPolys.length > 0) {
        const guianaFeature: Feature<MultiPolygon, { name: string }> = {
          type: "Feature",
          id: "254",
          properties: { name: "French Guiana" },
          geometry: { type: "MultiPolygon", coordinates: guianaPolys },
        };
        const d = pathGenerator(guianaFeature);
        if (d) {
          results.push({
            key: "254-guiana",
            id: "254",
            name: "French Guiana",
            d,
            visited: false,
          });
        }
      }

      if (europePolys.length > 0) {
        const metroFeature: Feature<MultiPolygon, { name: string }> = {
          type: "Feature",
          id: "250",
          properties: { name: "France" },
          geometry: { type: "MultiPolygon", coordinates: europePolys },
        };
        const d = pathGenerator(metroFeature);
        if (d) {
          results.push({
            key: "250-france",
            id: "250",
            name: "France",
            d,
            visited: VISITED_BY_ISO.has("250"),
          });
        }
      }
      continue;
    }

    const d = pathGenerator(f);
    if (!d) continue;

    const visitedMatch = VISITED_BY_ISO.get(id);
    results.push({
      key: `${id}-${rawName}`,
      id,
      name: visitedMatch?.name ?? rawName,
      d,
      visited: Boolean(visitedMatch),
    });
  }

  return results;
}

const COUNTRIES = buildRenderedCountries();

function projectPoint(coords: [number, number]): [number, number] {
  const pt = projection(coords);
  return pt ? [pt[0], pt[1]] : [MAP_W / 2, MAP_H / 2];
}

/* ------------------------------------------------------------------ */
/*  Camera Presets                                                    */
/* ------------------------------------------------------------------ */

interface CameraState {
  x: number;
  y: number;
  zoom: number;
}

type PresetId = "world" | "americas" | "caribbean" | "europe";

const CAMERA_PRESETS: Record<
  PresetId,
  { label: string; camera: CameraState }
> = {
  world: {
    label: "World",
    camera: { x: MAP_W / 2, y: MAP_H / 2, zoom: 1 },
  },
  americas: {
    label: "Americas",
    camera: { x: 245, y: 170, zoom: 2.05 },
  },
  caribbean: {
    label: "Caribbean",
    camera: { x: 266, y: 224, zoom: 4.2 },
  },
  europe: {
    label: "Europe",
    camera: { x: 492, y: 142, zoom: 3.1 },
  },
};

function clampCamera(x: number, y: number, zoom: number): CameraState {
  const clampedZoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));
  const halfW = MAP_W / (2 * clampedZoom);
  const halfH = MAP_H / (2 * clampedZoom);
  const padX = clampedZoom > 1 ? 30 : 0;
  const padY = clampedZoom > 1 ? 20 : 0;

  const minX = Math.min(MAP_W / 2, halfW - padX);
  const maxX = Math.max(MAP_W / 2, MAP_W - halfW + padX);
  const minY = Math.min(MAP_H / 2, halfH - padY);
  const maxY = Math.max(MAP_H / 2, MAP_H - halfH + padY);

  return {
    x: Math.max(minX, Math.min(maxX, x)),
    y: Math.max(minY, Math.min(maxY, y)),
    zoom: clampedZoom,
  };
}

/* ------------------------------------------------------------------ */
/*  Component                                                         */
/* ------------------------------------------------------------------ */

export default function WorldTravelMap() {
  const [camera, setCamera] = useState<CameraState>(
    CAMERA_PRESETS.world.camera,
  );
  const [activePreset, setActivePreset] = useState<PresetId | null>("world");
  const [selectedIso, setSelectedIso] = useState<string | null>(null);
  const [hoveredInfo, setHoveredInfo] = useState<{
    id: string;
    name: string;
    visited: boolean;
  } | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const mapFrameRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const activePointers = useRef<Map<number, { x: number; y: number }>>(
    new Map(),
  );
  const dragOrigin = useRef<{
    clientX: number;
    clientY: number;
    camX: number;
    camY: number;
    moved: boolean;
  } | null>(null);
  const pinchOrigin = useRef<{
    distance: number;
    zoom: number;
  } | null>(null);

  const selectedCountry = selectedIso
    ? (VISITED_BY_ISO.get(selectedIso) ?? null)
    : null;

  const worldPercent = (
    (VISITED_COUNTRIES.length / TOTAL_WORLD_COUNTRIES) *
    100
  ).toFixed(1);

  /* ---------------- Camera Controls ---------------- */

  function applyPreset(id: PresetId) {
    setActivePreset(id);
    setCamera(CAMERA_PRESETS[id].camera);
    if (id === "world") {
      setSelectedIso(null);
    }
  }

  function zoomBy(factor: number) {
    setActivePreset(null);
    setCamera((prev) => clampCamera(prev.x, prev.y, prev.zoom * factor));
  }

  function focusCountry(country: VisitedCountry, scrollToMap = false) {
    const [px, py] = projectPoint(country.coords);
    setSelectedIso(country.iso);
    setActivePreset(null);
    setCamera(clampCamera(px, py, Math.max(camera.zoom, country.focusZoom)));

    if (scrollToMap && mapFrameRef.current) {
      const rect = mapFrameRef.current.getBoundingClientRect();
      if (rect.top < 72 || rect.bottom > window.innerHeight) {
        mapFrameRef.current.scrollIntoView({
          behavior: "smooth",
          block: "center",
        });
      }
    }
  }

  function handleCountryClick(iso: string) {
    if (dragOrigin.current?.moved) return;
    const country = VISITED_BY_ISO.get(iso);
    if (!country) return;

    if (selectedIso === iso) {
      setSelectedIso(null);
      return;
    }

    setSelectedIso(iso);
    if (country.isMicrostate && camera.zoom < 3.0) {
      const [px, py] = projectPoint(country.coords);
      setActivePreset(null);
      setCamera(clampCamera(px, py, country.focusZoom));
    }
  }

  /* ---------------- Pointer Pan & Pinch Zoom ---------------- */

  function handlePointerDown(e: React.PointerEvent<SVGSVGElement>) {
    if (e.pointerType === "mouse" && e.button !== 0) return;

    activePointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    // Two-finger pinch gesture on touch screens
    if (activePointers.current.size === 2) {
      const pts = Array.from(activePointers.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      pinchOrigin.current = { distance: Math.max(1, dist), zoom: camera.zoom };
      setIsDragging(true);
      dragOrigin.current = null;
      return;
    }

    // Single-pointer drag when zoomed in (or mouse drag at any zoom)
    const target = e.target as HTMLElement;
    if (target.closest("[data-map-pin='true']")) return;
    if (e.pointerType === "touch" && camera.zoom <= 1.05) return;

    dragOrigin.current = {
      clientX: e.clientX,
      clientY: e.clientY,
      camX: camera.x,
      camY: camera.y,
      moved: false,
    };
    setIsDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function handlePointerMove(e: React.PointerEvent<SVGSVGElement>) {
    if (activePointers.current.has(e.pointerId)) {
      activePointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    // Pinch zoom
    if (activePointers.current.size === 2 && pinchOrigin.current) {
      const pts = Array.from(activePointers.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const nextZoom =
        pinchOrigin.current.zoom * (dist / pinchOrigin.current.distance);
      setActivePreset(null);
      setCamera((prev) => clampCamera(prev.x, prev.y, nextZoom));
      return;
    }

    if (!isDragging || !dragOrigin.current || !svgRef.current) return;

    const dxScreen = e.clientX - dragOrigin.current.clientX;
    const dyScreen = e.clientY - dragOrigin.current.clientY;
    if (Math.hypot(dxScreen, dyScreen) > 4) {
      dragOrigin.current.moved = true;
    }

    if (camera.zoom <= 1.01) return;

    const rect = svgRef.current.getBoundingClientRect();
    const scaleX = MAP_W / rect.width;
    const scaleY = MAP_H / rect.height;
    const dx = (dxScreen * scaleX) / camera.zoom;
    const dy = (dyScreen * scaleY) / camera.zoom;

    setActivePreset(null);
    setCamera((prev) =>
      clampCamera(
        dragOrigin.current!.camX - dx,
        dragOrigin.current!.camY - dy,
        prev.zoom,
      ),
    );
  }

  function handlePointerUp(e: React.PointerEvent<SVGSVGElement>) {
    activePointers.current.delete(e.pointerId);
    if (activePointers.current.size < 2) {
      pinchOrigin.current = null;
    }
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setIsDragging(false);
    // Keep moved flag briefly for the click event that fires right after pointerup
    const hadMoved = dragOrigin.current?.moved ?? false;
    if (hadMoved) {
      window.setTimeout(() => {
        dragOrigin.current = null;
      }, 0);
    } else {
      dragOrigin.current = null;
    }
  }

  function handleWheel(e: React.WheelEvent<SVGSVGElement>) {
    // Only capture Ctrl/Cmd + wheel (or trackpad pinch) so normal page scrolling stays smooth.
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    zoomBy(e.deltaY < 0 ? 1.18 : 0.85);
  }

  const invScale = 1 / Math.pow(camera.zoom, 0.72);
  const strokeScale = 1 / Math.pow(camera.zoom, 0.78);
  const selectedCoords = selectedCountry
    ? projectPoint(selectedCountry.coords)
    : null;

  return (
    <div className="space-y-6 w-full max-w-full">
      {/* Page Header + Compact Travel Stats */}
      <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-2xl">
          <h1 className="mb-2">Travel</h1>
          <p className="text-base sm:text-lg text-slate-700 leading-relaxed">
            Every country I&apos;ve visited so far. Tap any highlighted country
            or pick a region to explore.
          </p>
        </div>

        <div className="grid grid-cols-3 gap-2.5 sm:gap-3 shrink-0 w-full lg:w-auto">
          <StatPill
            value={String(VISITED_COUNTRIES.length)}
            label="Countries"
            accent="text-rsf-orange"
          />
          <StatPill
            value={String(TRAVEL_REGIONS.length)}
            label="Continents"
            accent="text-ob-2"
          />
          <StatPill
            value={`${worldPercent}%`}
            label="of World"
            accent="text-ob-3"
          />
        </div>
      </div>

      {/* Main Interactive World Map Card */}
      <div
        ref={mapFrameRef}
        className="rounded-2xl overflow-hidden border-2 border-ob-4/35 shadow-md bg-med-sand/85"
      >
        {/* Docked Toolbar: Region Presets + Zoom Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 sm:px-4 border-b border-ob-7/60 bg-med-sand/90">
          <div className="flex flex-wrap items-center gap-1.5">
            {(Object.keys(CAMERA_PRESETS) as PresetId[]).map((pid) => (
              <button
                key={pid}
                type="button"
                onClick={() => applyPreset(pid)}
                className={`px-2.5 py-1 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                  activePreset === pid
                    ? "bg-ob-1 text-white shadow-xs"
                    : "bg-white/85 text-ob-1 hover:bg-ob-9 border border-ob-6/40"
                }`}
              >
                {CAMERA_PRESETS[pid].label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 ml-auto">
            {/* Compact Legend on wider screens */}
            <div className="hidden md:flex items-center gap-3 mr-2 text-xs font-medium text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-xs bg-[#f59e3d] border border-[#b45309]/40 inline-block" />
                Visited
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-xs bg-[#f9f3e8] border border-[#9db6c2] inline-block" />
                Not Yet
              </span>
            </div>

            <div className="inline-flex items-center rounded-xl bg-white/90 border border-ob-6/40 p-0.5 shadow-2xs">
              <button
                type="button"
                onClick={() => zoomBy(0.72)}
                disabled={camera.zoom <= MIN_ZOOM + 0.01}
                aria-label="Zoom out"
                className="p-1.5 rounded-lg text-ob-1 hover:bg-ob-9 disabled:opacity-35 transition-colors cursor-pointer"
              >
                <ZoomOut size={15} />
              </button>
              <button
                type="button"
                onClick={() => zoomBy(1.45)}
                disabled={camera.zoom >= MAX_ZOOM - 0.01}
                aria-label="Zoom in"
                className="p-1.5 rounded-lg text-ob-1 hover:bg-ob-9 disabled:opacity-35 transition-colors cursor-pointer"
              >
                <ZoomIn size={15} />
              </button>
              <button
                type="button"
                onClick={() => applyPreset("world")}
                aria-label="Reset map view"
                className="p-1.5 rounded-lg text-ob-1 hover:bg-ob-9 transition-colors cursor-pointer border-l border-slate-200 ml-0.5"
              >
                <RotateCcw size={14} />
              </button>
            </div>
          </div>
        </div>

        {/* SVG Map Canvas */}
        <div className="relative w-full select-none bg-gradient-to-br from-[#bcebf8] via-[#90def0] to-[#77c9d4]">
          <svg
            ref={svgRef}
            viewBox={`0 0 ${MAP_W} ${MAP_H}`}
            preserveAspectRatio="xMidYMid meet"
            className={`w-full max-w-full block h-[270px] sm:h-auto sm:aspect-[960/500] ${
              camera.zoom > 1.05 ? "touch-none" : "touch-pan-y"
            } ${
              camera.zoom > 1.05
                ? isDragging
                  ? "cursor-grabbing"
                  : "cursor-grab"
                : "cursor-default"
            }`}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onWheel={handleWheel}
            onDoubleClick={() => zoomBy(1.55)}
            role="img"
            aria-label="Interactive world map showing the 27 countries Dylan Finlay has visited"
          >
            <defs>
              <linearGradient
                id="world-ocean-bg"
                x1="0%"
                y1="0%"
                x2="100%"
                y2="100%"
              >
                <stop offset="0%" stopColor="#bcebf8" />
                <stop offset="55%" stopColor="#90def0" />
                <stop offset="100%" stopColor="#77c9d4" />
              </linearGradient>

              <filter
                id="microstate-shadow"
                x="-50%"
                y="-50%"
                width="200%"
                height="200%"
              >
                <feDropShadow
                  dx="0"
                  dy="1"
                  stdDeviation="1.2"
                  floodColor="#03045e"
                  floodOpacity="0.28"
                />
              </filter>
            </defs>

            {/* Camera Transform Group */}
            <g
              style={{
                transform: `translate(${MAP_W / 2}px, ${MAP_H / 2}px) scale(${camera.zoom}) translate(${-camera.x}px, ${-camera.y}px)`,
                transition: isDragging
                  ? "none"
                  : "transform 460ms cubic-bezier(0.22, 1, 0.36, 1)",
              }}
            >
              {/* Globe Sphere Backdrop */}
              <path
                d={SPHERE_PATH}
                fill="url(#world-ocean-bg)"
                stroke="#023e8a"
                strokeOpacity={0.14}
                strokeWidth={1.1 * strokeScale}
              />

              {/* Subtle Lat/Lon Graticule */}
              <path
                d={GRATICULE_PATH}
                fill="none"
                stroke="#023e8a"
                strokeOpacity={0.07}
                strokeWidth={0.6 * strokeScale}
                pointerEvents="none"
              />

              {/* Country Polygons */}
              <g>
                {COUNTRIES.map((country) => {
                  const isSelected = selectedIso === country.id;
                  const isHovered = hoveredInfo?.id === country.id;

                  let fill = "#f9f3e8";
                  if (country.visited) {
                    fill = isSelected
                      ? "#e06800"
                      : isHovered
                        ? "#fb8500"
                        : "#f59e3d";
                  } else if (isHovered) {
                    fill = "#f2eadb";
                  }

                  return (
                    <path
                      key={country.key}
                      d={country.d}
                      fill={fill}
                      stroke={
                        isSelected
                          ? "#03045e"
                          : country.visited
                            ? "#ffffff"
                            : "#b4cad4"
                      }
                      strokeWidth={
                        (isSelected ? 1.45 : country.visited ? 0.8 : 0.55) *
                        strokeScale
                      }
                      strokeLinejoin="round"
                      className="transition-colors duration-150"
                      style={{
                        cursor: country.visited ? "pointer" : "inherit",
                      }}
                      onMouseEnter={() =>
                        setHoveredInfo({
                          id: country.id,
                          name: country.name,
                          visited: country.visited,
                        })
                      }
                      onMouseLeave={() => setHoveredInfo(null)}
                      onClick={() => handleCountryClick(country.id)}
                    />
                  );
                })}
              </g>

              {/* Microstate Marker Dots (Vatican City & Liechtenstein) */}
              <g>
                {MICROSTATE_COUNTRIES.map((micro) => {
                  const [mx, my] = projectPoint(micro.coords);
                  const isSelected = selectedIso === micro.iso;
                  const isHovered = hoveredInfo?.id === micro.iso;
                  const r = (isSelected || isHovered ? 5.2 : 3.8) * invScale;
                  const showLabel =
                    isSelected || isHovered || camera.zoom >= 3.0;

                  return (
                    <g
                      key={micro.iso}
                      transform={`translate(${mx}, ${my})`}
                      data-map-pin="true"
                      className="cursor-pointer outline-none"
                      role="button"
                      tabIndex={0}
                      aria-label={`${micro.name}, visited`}
                      onMouseEnter={() =>
                        setHoveredInfo({
                          id: micro.iso,
                          name: micro.name,
                          visited: true,
                        })
                      }
                      onMouseLeave={() => setHoveredInfo(null)}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleCountryClick(micro.iso);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          handleCountryClick(micro.iso);
                        }
                      }}
                    >
                      {isSelected && (
                        <circle
                          r={r + 3.2 * invScale}
                          fill="none"
                          stroke="#03045e"
                          strokeWidth={1.5 * invScale}
                          pointerEvents="none"
                        />
                      )}
                      <circle
                        r={Math.max(11 * invScale, r * 2.2)}
                        fill="transparent"
                      />
                      <circle
                        r={r}
                        fill={isSelected ? "#e06800" : "#fb8500"}
                        stroke="#ffffff"
                        strokeWidth={1.6 * invScale}
                        filter="url(#microstate-shadow)"
                      />
                      {showLabel && (
                        <text
                          x={0}
                          y={
                            (micro.iso === "438" ? -8.5 : 13.5) * invScale
                          }
                          textAnchor="middle"
                          fontSize={10 * invScale}
                          fontWeight={700}
                          fill="#03045e"
                          stroke="rgba(255,255,255,0.92)"
                          strokeWidth={3 * invScale}
                          paintOrder="stroke"
                          pointerEvents="none"
                        >
                          {micro.name}
                        </text>
                      )}
                    </g>
                  );
                })}
              </g>

              {/* Soft Focus Pin when a non-microstate country is selected */}
              {selectedCountry &&
                !selectedCountry.isMicrostate &&
                selectedCoords && (
                  <g
                    transform={`translate(${selectedCoords[0]}, ${selectedCoords[1]})`}
                    pointerEvents="none"
                  >
                    <circle
                      r={6 * invScale}
                      fill="none"
                      stroke="#ffffff"
                      strokeWidth={2 * invScale}
                      className="travel-home-beacon"
                    />
                    <circle
                      r={3.5 * invScale}
                      fill="#03045e"
                      stroke="#ffffff"
                      strokeWidth={1.5 * invScale}
                    />
                  </g>
                )}
            </g>

            {/* Minimalist Compass Rose (Bottom-Right so it never overlaps the bottom-left info pill) */}
            <g
              transform="translate(918, 456)"
              opacity={0.38}
              pointerEvents="none"
            >
              <circle
                r={15}
                fill="none"
                stroke="#023e8a"
                strokeWidth={0.9}
                strokeDasharray="2 2"
              />
              <polygon points="0,-13 3,-2.5 0,-4 -3,-2.5" fill="#023e8a" />
              <polygon points="0,13 2.5,2.5 0,4 -2.5,2.5" fill="#0077b6" />
              <polygon points="-13,0 -2.5,-2.5 -4,0 -2.5,2.5" fill="#0077b6" />
              <polygon points="13,0 2.5,-2.5 4,0 2.5,2.5" fill="#0077b6" />
              <text
                x={0}
                y={-17}
                textAnchor="middle"
                fontSize={8}
                fontWeight={700}
                fill="#023e8a"
              >
                N
              </text>
            </g>
          </svg>

          {/* Bottom-Left Floating Status Pill (Hovered or Selected Country) */}
          <div className="absolute bottom-2.5 left-2.5 sm:bottom-3.5 sm:left-3.5 z-10 flex flex-wrap items-center gap-2 max-w-[calc(100%-1.5rem)] pointer-events-none">
            {selectedCountry ? (
              <div className="pointer-events-auto inline-flex items-center gap-2 rounded-full bg-ob-1/95 text-white px-3.5 py-1.5 text-xs sm:text-sm font-semibold shadow-md backdrop-blur-sm">
                <span aria-hidden="true">{selectedCountry.flag}</span>
                <span>{selectedCountry.name}</span>
                <span className="hidden sm:inline text-ob-7 font-normal text-xs">
                  · {selectedCountry.region}
                </span>
                <button
                  type="button"
                  onClick={() => focusCountry(selectedCountry, false)}
                  aria-label={`Zoom to ${selectedCountry.name}`}
                  className="ml-0.5 p-0.5 rounded-full text-ob-8 hover:text-white hover:bg-white/15 transition-colors cursor-pointer"
                  title="Zoom in"
                >
                  <MapPin size={13} />
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedIso(null)}
                  aria-label="Clear selection"
                  className="p-0.5 rounded-full text-ob-8 hover:text-white hover:bg-white/15 transition-colors cursor-pointer"
                  title="Clear"
                >
                  <X size={13} />
                </button>
              </div>
            ) : hoveredInfo ? (
              <div className="rounded-full bg-ob-1/90 text-white px-3 py-1 text-xs font-medium shadow-sm backdrop-blur-sm">
                {hoveredInfo.visited && VISITED_BY_ISO.get(hoveredInfo.id)?.flag
                  ? `${VISITED_BY_ISO.get(hoveredInfo.id)?.flag} `
                  : ""}
                {hoveredInfo.name}
                {hoveredInfo.visited && (
                  <span className="ml-1.5 text-rsf-yellow font-semibold">
                    · Visited
                  </span>
                )}
              </div>
            ) : null}
          </div>
        </div>

        {/* Subtle Footer Strip inside Map Card */}
        <div className="px-3 py-2 sm:px-4 flex flex-wrap items-center justify-between gap-2 text-[11px] sm:text-xs text-slate-600 bg-med-sand/90 border-t border-ob-7/50">
          <span>
            <span className="hidden sm:inline">
              Click any highlighted country to spotlight it, double-click or use
              + / - to zoom, and drag to pan.
            </span>
            <span className="sm:hidden">
              Tap a region or use + / - to zoom, then drag to pan.
            </span>
          </span>
          <span className="inline-flex md:hidden items-center gap-3 font-medium">
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-xs bg-[#f59e3d] inline-block" />
              Visited
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-xs bg-[#f9f3e8] border border-[#9db6c2] inline-block" />
              Not Yet
            </span>
          </span>
        </div>
      </div>

      {/* Clear Link Banner to the Detailed 4-Month Exchange Trip Map */}
      <Link
        href="/extra/europe-travel"
        className="group block rounded-2xl bg-rsf-orange/75 hover:bg-rsf-orange/85 p-5 sm:p-6 shadow-sm hover:shadow-md transition-all"
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="p-2.5 rounded-xl bg-med-sand/90 text-ob-1 shrink-0 shadow-2xs">
              <Compass size={24} />
            </div>
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-ob-1/80 mb-0.5">
                Detailed Trip Map
              </div>
              <h2 className="text-xl sm:text-2xl font-semibold text-ob-1 mb-1">
                4-Month Europe &amp; Morocco Exchange Map
              </h2>
              <p className="text-sm sm:text-base text-slate-900/90 leading-relaxed">
                Looking for the full breakdown of my Stuttgart term? Explore all
                35 stops, Eurail routes, weekend trips, and linked photo albums.
              </p>
            </div>
          </div>

          <span className="inline-flex items-center justify-center gap-2 rounded-xl bg-ob-2 group-hover:bg-ob-1 text-white px-4 py-2.5 text-sm font-semibold shrink-0 shadow-xs transition-colors">
            Open Exchange Map
            <ArrowRight
              size={16}
              className="group-hover:translate-x-0.5 transition-transform"
            />
          </span>
        </div>
      </Link>

      {/* Countries Visited Checklist Grouped by Continent */}
      <div className="tile-sand">
        <div className="flex flex-wrap items-baseline justify-between gap-2 mb-5">
          <h2 className="text-2xl sm:text-3xl font-semibold border-b-4 border-rsf-orange inline-flex items-center gap-2 pb-1">
            <Globe size={24} className="text-ob-2" />
            Countries Visited ({VISITED_COUNTRIES.length})
          </h2>
          <p className="text-xs sm:text-sm text-slate-600">
            Select any country to highlight and zoom to it on the map.
          </p>
        </div>

        <div className="space-y-6">
          {TRAVEL_REGIONS.map((region) => {
            const list = getCountriesByRegion(region);
            return (
              <div key={region}>
                <div className="flex items-center gap-2 mb-3">
                  <h3 className="text-sm sm:text-base font-bold uppercase tracking-wide text-ob-2">
                    {region}
                  </h3>
                  <span className="rounded-full bg-ob-9 text-ob-1 text-xs font-bold px-2 py-0.5 tabular-nums">
                    {list.length}
                  </span>
                </div>

                <div className="flex flex-wrap gap-2">
                  {list.map((country) => {
                    const isSelected = selectedIso === country.iso;
                    return (
                      <button
                        key={country.iso}
                        type="button"
                        onClick={() => focusCountry(country, true)}
                        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs sm:text-sm font-medium transition-all cursor-pointer border ${
                          isSelected
                            ? "bg-ob-2 text-white border-ob-2 shadow-sm scale-[1.02]"
                            : "bg-white/85 text-slate-800 border-ob-7/70 hover:bg-ob-9 hover:border-ob-4 hover:text-ob-1"
                        }`}
                      >
                        <span aria-hidden="true">{country.flag}</span>
                        <span>{country.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Subcomponents                                                     */
/* ------------------------------------------------------------------ */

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
    <div className="rounded-xl bg-med-sand/85 border border-ob-7/60 px-3 py-2.5 text-center shadow-2xs min-w-[84px]">
      <div
        className={`text-lg sm:text-xl font-bold leading-tight tabular-nums ${accent}`}
      >
        {value}
      </div>
      <div className="text-[11px] font-medium text-slate-600 mt-0.5">
        {label}
      </div>
    </div>
  );
}
