import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  Maximize2,
  Minus,
  PanelRight,
  Plus,
  SlidersHorizontal,
} from "lucide-react";
import type {
  CompassNorthStarKey,
  CompassStrategyRole,
  Entry,
  LevelUpCompass,
  LevelUpResource,
  LevelUpSkillNode,
  ListCollection,
  ListItem,
} from "../../../types";
import {
  countSectionBullets,
  FEEDBACK_ROUTE_META,
  getSortedVisionPhotos,
  hasRichContent,
  NORTH_STAR_KEYS,
  NORTH_STAR_META,
  STRATEGY_ROLE_META,
} from "../../../lib/compassUtils";
import type { CompassSelection } from "./CompassTypes";
import {
  CompassMapBackgroundLayer,
  loadMapBgId,
  MAP_BACKGROUND_OPTIONS,
  saveMapBgId,
  type CompassMapBgId,
} from "./CompassMapBackgrounds";
import {
  CompassMapInspectorPane,
  type MapInspectTarget,
  type MapRingKey,
} from "./CompassMapInspectorPane";

interface CompassMapLensProps {
  compass: LevelUpCompass;
  selection: CompassSelection | null;
  families: string[];
  skills: LevelUpSkillNode[];
  resources: LevelUpResource[];
  lists: ListCollection[];
  listItems: ListItem[];
  notes: Entry[];
  focusCount: number;
  recentLogsCount: number;
  achievementsCount: number;
  onSelect: (sel: CompassSelection) => void;
  onUpdateCompass: (updater: (prev: LevelUpCompass) => LevelUpCompass) => void;
  onOpenAddCard: (categoryId?: string) => void;
  onJumpToFamily: (family: string, target: "skill-tree" | "cockpit") => void;
  onJumpToList: (listId: string) => void;
  onJumpToNote: (noteId: string) => void;
  onJumpToView: (view: "focus" | "timeline" | "achievements" | "lists") => void;
  onOpenLogFeedback?: () => void;
  onToast: (message: string, tone?: "neutral" | "success") => void;
}

type LabelMode = "compact" | "full";
type LabelOverflowMode = "truncate" | "wrap";
type MotionMode = "off" | "calm" | "lively";
type RingFlowMode = "static" | "drift" | "pulse" | "both";
type AnimationSpeed = "slow" | "normal" | "brisk";
type MapLayoutMode = "orbital" | "constellation";
type DisplayPopoverTab = "display" | "backdrop";

interface MapNode {
  key: string;
  ring: MapRingKey;
  title: string;
  shortTitle: string;
  subtitle: string;
  layerLabel: string;
  hint: string;
  inspectHint: string;
  x: number;
  y: number;
  baseRadius: number;
  angleDeg: number;
  r: number;
  color: "accent" | "evergreen" | "primary" | "secondary" | "muted";
  selected?: boolean;
  resolved?: boolean;
  planRole?: CompassStrategyRole;
  actionId?: "focus" | "timeline" | "achievements";
  labelBelowOffset?: number;
  coreCategoryId?: string;
  coreTier?: number;
  coreSubRingSpeed?: number;
  inspectTarget: MapInspectTarget;
  onDirectClick: () => void;
}

interface MapEdge {
  id: string;
  from: string;
  to: string;
  kind: "link" | "feedback" | "anchor";
  curvePull?: number;
}

const LABEL_MODE_STORAGE_KEY = "kanso_compass_map_labels_v1";
const LABEL_OVERFLOW_STORAGE_KEY = "kanso_compass_map_label_overflow_v1";
const MOTION_MODE_STORAGE_KEY = "kanso_compass_map_motion_v1";
const RING_FLOW_STORAGE_KEY = "kanso_compass_map_ring_flow_v1";
const ANIM_SPEED_STORAGE_KEY = "kanso_compass_map_speed_v1";
const TWINKLE_STARS_STORAGE_KEY = "kanso_compass_map_twinkle_v1";
const LAYOUT_MODE_STORAGE_KEY = "kanso_compass_map_layout_v1";
const INSPECTOR_OPEN_STORAGE_KEY = "kanso_compass_map_inspector_v1";

function loadLabelMode(): LabelMode {
  try {
    const raw = window.localStorage.getItem(LABEL_MODE_STORAGE_KEY);
    if (raw === "compact" || raw === "full") return raw;
  } catch {
    // ignore storage errors
  }
  return "compact";
}

function loadLabelOverflowMode(): LabelOverflowMode {
  try {
    const raw = window.localStorage.getItem(LABEL_OVERFLOW_STORAGE_KEY);
    if (raw === "truncate" || raw === "wrap") return raw;
  } catch {
    // ignore storage errors
  }
  return "truncate";
}

function loadMotionMode(): MotionMode {
  try {
    const raw = window.localStorage.getItem(MOTION_MODE_STORAGE_KEY);
    if (raw === "off" || raw === "calm" || raw === "lively") return raw;
  } catch {
    // ignore storage errors
  }
  return "calm";
}

function loadRingFlowMode(): RingFlowMode {
  try {
    const raw = window.localStorage.getItem(RING_FLOW_STORAGE_KEY);
    if (raw === "static" || raw === "drift" || raw === "pulse" || raw === "both") {
      return raw;
    }
  } catch {
    // ignore storage errors
  }
  return "drift";
}

function loadAnimationSpeed(): AnimationSpeed {
  try {
    const raw = window.localStorage.getItem(ANIM_SPEED_STORAGE_KEY);
    if (raw === "slow" || raw === "normal" || raw === "brisk") return raw;
  } catch {
    // ignore storage errors
  }
  return "normal";
}

function loadTwinkleStars(): boolean {
  try {
    const raw = window.localStorage.getItem(TWINKLE_STARS_STORAGE_KEY);
    if (raw === "false") return false;
  } catch {
    // ignore storage errors
  }
  return true;
}

function loadLayoutMode(): MapLayoutMode {
  try {
    const raw = window.localStorage.getItem(LAYOUT_MODE_STORAGE_KEY);
    if (raw === "orbital" || raw === "constellation") return raw;
  } catch {
    // ignore storage errors
  }
  return "orbital";
}

function loadInspectorOpen(): boolean {
  try {
    return window.localStorage.getItem(INSPECTOR_OPEN_STORAGE_KEY) === "true";
  } catch {
    // ignore storage errors
  }
  return false;
}

function truncateText(text: string, max: number): string {
  const clean = text.trim();
  if (clean.length <= max) return clean;
  return `${clean.slice(0, Math.max(1, max - 1)).trimEnd()}…`;
}

function wrapTextLines(text: string, maxChars: number, maxLines = 3): string[] {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return [""];
  if (clean.length <= maxChars) return [clean];
  const words = clean.split(" ");
  const lines: string[] = [];
  let current = "";

  for (let i = 0; i < words.length; i += 1) {
    const word = words[i];
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxChars) {
      current = candidate;
    } else if (!current) {
      if (lines.length === maxLines - 1) {
        const rest = words.slice(i).join(" ");
        lines.push(truncateText(rest, maxChars + 2));
        current = "";
        break;
      }
      lines.push(word.slice(0, maxChars));
      current = word.slice(maxChars);
    } else {
      lines.push(current);
      if (lines.length === maxLines - 1) {
        const rest = words.slice(i).join(" ");
        lines.push(truncateText(rest, maxChars + 2));
        current = "";
        break;
      }
      current = word;
    }
  }
  if (current) lines.push(truncateText(current, maxChars + 2));
  return lines.slice(0, maxLines);
}

function toTitleCase(text: string): string {
  return text.replace(
    /(^|[\s\-/—·])([a-z])/g,
    (_, prefix: string, ch: string) => prefix + ch.toUpperCase(),
  );
}

function polar(radius: number, angleDeg: number): { x: number; y: number } {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    x: Math.cos(rad) * radius,
    y: Math.sin(rad) * radius,
  };
}

function regularPolygonPoints(sides: number, radius: number, rotDeg = 0): string {
  const pts: string[] = [];
  for (let i = 0; i < sides; i++) {
    const rad = ((rotDeg + (360 / sides) * i) * Math.PI) / 180;
    pts.push(
      `${(Math.cos(rad) * radius).toFixed(2)},${(Math.sin(rad) * radius).toFixed(2)}`,
    );
  }
  return pts.join(" ");
}

function describeCurvedPath(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  pull = 0.28,
): string {
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  const cx = mx * (1 - pull);
  const cy = my * (1 - pull);
  return `M ${x1.toFixed(1)} ${y1.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`;
}

function describeVerticalStrataPath(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): string {
  const midY = (y1 + y2) / 2;
  return `M ${x1.toFixed(1)} ${y1.toFixed(1)} C ${x1.toFixed(1)} ${midY.toFixed(1)}, ${x2.toFixed(1)} ${midY.toFixed(1)}, ${x2.toFixed(1)} ${y2.toFixed(1)}`;
}


function describeArcPath(
  radius: number,
  startDeg: number,
  endDeg: number,
): string {
  const s = polar(radius, startDeg);
  const e = polar(radius, endDeg);
  const largeArc = Math.abs(endDeg - startDeg) > 180 ? 1 : 0;
  const sweep = endDeg > startDeg ? 1 : 0;
  return `M ${s.x.toFixed(1)} ${s.y.toFixed(1)} A ${radius} ${radius} 0 ${largeArc} ${sweep} ${e.x.toFixed(1)} ${e.y.toFixed(1)}`;
}

function getLabelPlacement(angleDeg: number, nodeR: number) {
  const rad = (angleDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const gap = nodeR + 10;

  if (Math.abs(cos) < 0.22) {
    return {
      textAnchor: "middle" as const,
      dx: 0,
      dy: sin < 0 ? -gap - 2 : gap + 12,
      subDy: sin < 0 ? -gap + 11 : gap + 24,
    };
  }
  if (cos > 0) {
    return {
      textAnchor: "start" as const,
      dx: gap,
      dy: 3.5,
      subDy: 16,
    };
  }
  return {
    textAnchor: "end" as const,
    dx: -gap,
    dy: 3.5,
    subDy: 16,
  };
}

function nodeAccentColor(color: MapNode["color"]): string {
  switch (color) {
    case "accent":
      return "var(--map-accent)";
    case "evergreen":
      return "var(--map-evergreen)";
    case "primary":
      return "var(--map-text-primary)";
    case "secondary":
      return "var(--map-text-secondary)";
    default:
      return "var(--map-text-muted)";
  }
}

const NORTH_STAR_ANGLES: Record<CompassNorthStarKey, number> = {
  purpose: -90,
  vision: 30,
  mission: 150,
};

const RING_META: Record<
  MapRingKey,
  { label: string; subtitle: string; colorVar: string }
> = {
  meaning: {
    label: "Meaning Of Life",
    subtitle: "Core anchor guiding values toward happiness",
    colorVar: "var(--map-accent)",
  },
  core: {
    label: "Core Of Code",
    subtitle: "Values, beliefs & guiding principles",
    colorVar: "var(--map-text-primary)",
  },
  stars: {
    label: "North Stars",
    subtitle: "Purpose, Vision & Mission triad",
    colorVar: "var(--map-accent)",
  },
  systems: {
    label: "Systems & Domains",
    subtitle: "Skill families powering capability",
    colorVar: "var(--map-text-secondary)",
  },
  plans: {
    label: "Goals & Plans",
    subtitle: "Linked strategy lists & objectives",
    colorVar: "var(--map-accent)",
  },
  actions: {
    label: "Actions & Outcomes",
    subtitle: "Focus, Timeline logs & captured proof",
    colorVar: "var(--map-evergreen)",
  },
  feedback: {
    label: "Feedback Loop",
    subtitle: "Lessons routed back into your compass",
    colorVar: "var(--map-evergreen)",
  },
};

/** Very slow meditative angular speeds (deg/sec) — inner faster than outer */
const ORBIT_SPEED_DEG_PER_SEC: Partial<Record<MapRingKey, number>> = {
  core: 2.2,
  stars: 1.35,
  systems: 0.95,
  plans: 0.72,
  actions: 0.56,
  feedback: 0.42,
};

interface CoreCategoryStyle {
  tier: number;
  radius: number;
  stroke: string;
  fillSoft: string;
  orbitDash: string | undefined;
  orbitSpeed: number;
  shape: "star4" | "double-orb" | "prism-diamond" | "cut-hex";
}

const CORE_CATEGORY_STYLES: CoreCategoryStyle[] = [
  // Tier 0: Values — largest, radiant 4-point star, primary accent tint
  {
    tier: 0,
    radius: 9.5,
    stroke: "var(--map-accent)",
    fillSoft: "color-mix(in srgb, var(--map-accent) 22%, var(--map-surface))",
    orbitDash: undefined,
    orbitSpeed: 2.6,
    shape: "star4",
  },
  // Tier 1: Beliefs — double concentric conviction orb, warm accent-primary blend
  {
    tier: 1,
    radius: 8,
    stroke: "color-mix(in srgb, var(--map-accent) 55%, var(--map-text-primary))",
    fillSoft: "color-mix(in srgb, var(--map-accent) 12%, var(--map-surface))",
    orbitDash: "8 5",
    orbitSpeed: 2.2,
    shape: "double-orb",
  },
  // Tier 2: Paradigms — prism diamond frame, cool evergreen-accent blend
  {
    tier: 2,
    radius: 7,
    stroke: "color-mix(in srgb, var(--map-evergreen) 58%, var(--map-accent))",
    fillSoft: "color-mix(in srgb, var(--map-evergreen) 14%, var(--map-surface))",
    orbitDash: "4 5",
    orbitSpeed: 1.85,
    shape: "prism-diamond",
  },
  // Tier 3: Principles — smallest, crisp cut hexagon, grounded evergreen-secondary blend
  {
    tier: 3,
    radius: 6,
    stroke: "color-mix(in srgb, var(--map-evergreen) 42%, var(--map-text-secondary))",
    fillSoft: "color-mix(in srgb, var(--map-evergreen) 10%, var(--map-surface))",
    orbitDash: "2 4",
    orbitSpeed: 1.55,
    shape: "cut-hex",
  },
];

function resolveCoreCategoryTier(
  cat: { id?: string; name?: string; sortOrder?: number } | undefined,
  fallbackIndex: number,
): number {
  const key = `${cat?.id ?? ""} ${cat?.name ?? ""}`.toLowerCase();
  if (key.includes("value")) return 0;
  if (key.includes("belief")) return 1;
  if (key.includes("paradigm")) return 2;
  if (key.includes("principle")) return 3;
  return (cat?.sortOrder ?? fallbackIndex) % CORE_CATEGORY_STYLES.length;
}

function getCoreCategoryStyle(tier: number | undefined): CoreCategoryStyle {
  if (tier === undefined || !Number.isFinite(tier)) return CORE_CATEGORY_STYLES[0];
  return CORE_CATEGORY_STYLES[((tier % CORE_CATEGORY_STYLES.length) + CORE_CATEGORY_STYLES.length) % CORE_CATEGORY_STYLES.length];
}

const HEX_POINTS = regularPolygonPoints(6, 12.5, 0);
const OCT_POINTS = regularPolygonPoints(8, 11.5, 22.5);
const DIAMOND_POINTS = regularPolygonPoints(4, 12.5, -90);

function getTargetNodeKey(target: MapInspectTarget): string | null {
  if (!target) return null;
  if (target.kind === "meaning") return "meaning";
  if (target.kind === "north-star") return `star:${target.key}`;
  if (target.kind === "code-card") return `card:${target.id}`;
  if (target.kind === "family") return `family:${target.name}`;
  if (target.kind === "list") return `list:${target.id}`;
  if (target.kind === "action") return `action:${target.id}`;
  if (target.kind === "feedback") return `feedback:${target.id}`;
  return null;
}

export const CompassMapLens: React.FC<CompassMapLensProps> = ({
  compass,
  selection,
  families,
  skills,
  resources,
  lists,
  listItems,
  notes,
  focusCount,
  recentLogsCount,
  achievementsCount,
  onSelect,
  onUpdateCompass,
  onOpenAddCard,
  onJumpToFamily,
  onJumpToList,
  onJumpToNote,
  onJumpToView,
  onOpenLogFeedback,
  onToast,
}) => {
  const [labelMode, setLabelMode] = useState<LabelMode>(() => loadLabelMode());
  const [labelOverflowMode, setLabelOverflowMode] = useState<LabelOverflowMode>(() =>
    loadLabelOverflowMode(),
  );
  const [motionMode, setMotionMode] = useState<MotionMode>(() => loadMotionMode());
  const [ringFlowMode, setRingFlowMode] = useState<RingFlowMode>(() => loadRingFlowMode());
  const [animSpeed, setAnimSpeed] = useState<AnimationSpeed>(() => loadAnimationSpeed());
  const [twinkleStars, setTwinkleStars] = useState<boolean>(() => loadTwinkleStars());
  const [mapLayout, setMapLayout] = useState<MapLayoutMode>(() => loadLayoutMode());
  const [bgId, setBgId] = useState<CompassMapBgId>(() => loadMapBgId());
  const [displayMenuOpen, setDisplayMenuOpen] = useState(false);
  const [displayTab, setDisplayTab] = useState<DisplayPopoverTab>("display");
  const [inspectorOpen, setInspectorOpen] = useState<boolean>(() =>
    loadInspectorOpen(),
  );
  const [inspectTarget, setInspectTarget] = useState<MapInspectTarget>(null);

  const [hoveredKey, setHoveredKey] = useState<string | null>(null);
  const [hoveredRing, setHoveredRing] = useState<MapRingKey | null>(null);
  const [portalHovered, setPortalHovered] = useState(false);

  const [isMobile, setIsMobile] = useState<boolean>(() =>
    typeof window !== "undefined" ? window.innerWidth < 1024 : false,
  );
  const [sheetSnap, setSheetSnap] = useState<"collapsed" | "half" | "expanded">("half");

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(max-width: 1023px)");
    const onChange = () => setIsMobile(mq.matches);
    onChange();
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  // Automatically bring mobile bottom sheet to half height when selecting a node
  useEffect(() => {
    if (isMobile && inspectorOpen && inspectTarget) {
      setSheetSnap((prev) => (prev === "collapsed" ? "half" : prev));
    }
  }, [isMobile, inspectorOpen, inspectTarget]);

  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const displayMenuRef = useRef<HTMLDivElement>(null);
  const [viewport, setViewport] = useState({ width: 960, height: 640 });
  const viewportRef = useRef({ width: 960, height: 640 });
  viewportRef.current = viewport;
  const [zoom, setZoom] = useState(0.68);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);

  const livePanRef = useRef({ x: 0, y: 0 });
  const liveZoomRef = useRef(0.68);
  const isGesturingRef = useRef(false);
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const orbitElapsedRef = useRef(0);
  const inertiaRafRef = useRef<number>(0);
  const velocityRef = useRef({ vx: 0, vy: 0, lastX: 0, lastY: 0, lastTs: 0 });
  const pinchRef = useRef({
    active: false,
    wasPinch: false,
    startDist: 1,
    startZoom: 0.68,
    worldFocalX: 0,
    worldFocalY: 0,
  });
  const sheetDragRef = useRef<{ active: boolean; startY: number; moved: boolean }>({
    active: false,
    startY: 0,
    moved: false,
  });

  const hasAutoFittedRef = useRef(false);
  const dragStateRef = useRef<{
    active: boolean;
    pointerId: number;
    pointerType: string;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    moved: boolean;
  }>({
    active: false,
    pointerId: -1,
    pointerType: "",
    startX: 0,
    startY: 0,
    originX: 0,
    originY: 0,
    moved: false,
  });
  const suppressClickRef = useRef(false);

  // Sync refs when React state updates outside active gesture (e.g. Fit / +/- buttons)
  useEffect(() => {
    if (!isGesturingRef.current) {
      livePanRef.current = pan;
    }
  }, [pan]);
  useEffect(() => {
    if (!isGesturingRef.current) {
      liveZoomRef.current = zoom;
    }
  }, [zoom]);

  const applyLiveViewBox = useCallback((px: number, py: number, z: number) => {
    const svg = svgRef.current;
    if (!svg) return;
    const safeZ = Number.isFinite(z) ? Math.max(0.1, z) : 0.68;
    const safePx = Number.isFinite(px) ? px : 0;
    const safePy = Number.isFinite(py) ? py : 0;
    const vpW = Math.max(1, viewportRef.current.width || 900);
    const vpH = Math.max(1, viewportRef.current.height || 680);
    const vbW = vpW / safeZ;
    const vbH = vpH / safeZ;
    const vbX = -safePx / safeZ - vbW / 2;
    const vbY = -safePy / safeZ - vbH / 2;
    svg.setAttribute(
      "viewBox",
      `${vbX.toFixed(2)} ${vbY.toFixed(2)} ${vbW.toFixed(2)} ${vbH.toFixed(2)}`,
    );
  }, []);

  const stopInertia = useCallback((releaseGesture = false) => {
    if (inertiaRafRef.current) {
      window.cancelAnimationFrame(inertiaRafRef.current);
      inertiaRafRef.current = 0;
    }
    if (releaseGesture && isGesturingRef.current) {
      isGesturingRef.current = false;
      setPan({ ...livePanRef.current });
    }
  }, []);

  const resetAllPointers = useCallback(() => {
    activePointersRef.current.clear();
    pinchRef.current.active = false;
    pinchRef.current.wasPinch = false;
    dragStateRef.current.active = false;
    dragStateRef.current.moved = false;
    if (isGesturingRef.current && !inertiaRafRef.current) {
      isGesturingRef.current = false;
      setIsDragging(false);
      setZoom(Number(Math.min(2.4, Math.max(0.3, liveZoomRef.current)).toFixed(3)));
      setPan({ ...livePanRef.current });
    } else {
      setIsDragging(false);
    }
  }, []);

  useEffect(() => () => stopInertia(false), [stopInertia]);

  const activeBgOption = useMemo(
    () =>
      MAP_BACKGROUND_OPTIONS.find((opt) => opt.id === bgId) ??
      MAP_BACKGROUND_OPTIONS[0],
    [bgId],
  );

  const selectBg = (next: CompassMapBgId) => {
    setBgId(next);
    saveMapBgId(next);
  };

  const toggleLabelMode = (next: LabelMode) => {
    setLabelMode(next);
    try {
      window.localStorage.setItem(LABEL_MODE_STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
  };

  const toggleLabelOverflowMode = (next: LabelOverflowMode) => {
    setLabelOverflowMode(next);
    try {
      window.localStorage.setItem(LABEL_OVERFLOW_STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
  };

  const selectMotionMode = (next: MotionMode) => {
    setMotionMode(next);
    try {
      window.localStorage.setItem(MOTION_MODE_STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
  };

  const selectRingFlowMode = (next: RingFlowMode) => {
    setRingFlowMode(next);
    try {
      window.localStorage.setItem(RING_FLOW_STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
  };

  const selectAnimationSpeed = (next: AnimationSpeed) => {
    setAnimSpeed(next);
    try {
      window.localStorage.setItem(ANIM_SPEED_STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
  };

  const toggleTwinkleStars = () => {
    setTwinkleStars((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(TWINKLE_STARS_STORAGE_KEY, String(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const selectMapLayout = (next: MapLayoutMode) => {
    setMapLayout(next);
    try {
      window.localStorage.setItem(LAYOUT_MODE_STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
  };

  const toggleInspector = () => {
    setInspectorOpen((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(INSPECTOR_OPEN_STORAGE_KEY, String(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const closeInspector = () => {
    setInspectorOpen(false);
    try {
      window.localStorage.setItem(INSPECTOR_OPEN_STORAGE_KEY, "false");
    } catch {
      // ignore storage errors
    }
  };

  useEffect(() => {
    if (!displayMenuOpen) return;
    const onDocPointerDown = (e: PointerEvent) => {
      if (
        displayMenuRef.current &&
        !displayMenuRef.current.contains(e.target as Node)
      ) {
        setDisplayMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDisplayMenuOpen(false);
    };
    document.addEventListener("pointerdown", onDocPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onDocPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [displayMenuOpen]);

  const categoryById = useMemo(
    () => new Map(compass.categories.map((c) => [c.id, c])),
    [compass.categories],
  );
  const sortedCategories = useMemo(
    () => [...compass.categories].sort((a, b) => a.sortOrder - b.sortOrder),
    [compass.categories],
  );
  const listById = useMemo(() => new Map(lists.map((l) => [l.id, l])), [lists]);

  const listStats = useMemo(() => {
    const map = new Map<string, { total: number; done: number }>();
    for (const item of listItems) {
      const cur = map.get(item.listId) ?? { total: 0, done: 0 };
      cur.total += 1;
      if (item.status === "done") cur.done += 1;
      map.set(item.listId, cur);
    }
    return map;
  }, [listItems]);

  const familyStats = useMemo(() => {
    const map = new Map<string, { skills: number; active: number }>();
    for (const fam of families) map.set(fam, { skills: 0, active: 0 });
    for (const s of skills) {
      const cur = map.get(s.family);
      if (cur) cur.skills += 1;
    }
    for (const r of resources) {
      if (r.family && r.status === "active") {
        const cur = map.get(r.family);
        if (cur) cur.active += 1;
      }
    }
    return map;
  }, [families, skills, resources]);

  // Smooth continuous semantic zoom expansion (Orbital Rings mode only)
  // Quantized gently so zooming stays silky smooth while panning never rebuilds graph.
  const zoomExpandKey =
    mapLayout === "orbital"
      ? Math.round(Math.max(0, Math.min(1.65, (zoom - 0.65) * 0.72)) * 40) / 40
      : 0;
  const nodeZoomBalance =
    mapLayout === "orbital"
      ? 1 / Math.pow(Math.max(1, zoom / 0.9), 0.24)
      : 1;
  const emblemScale = (inspectorOpen ? 1.2 : 1) * nodeZoomBalance;
  const labelScale = mapLayout === "orbital" ? nodeZoomBalance : 1;

  const inspectedNodeKey = inspectorOpen ? getTargetNodeKey(inspectTarget) : null;
  const inspectedRing =
    inspectorOpen && inspectTarget?.kind === "ring" ? inspectTarget.ring : null;

  const graph = useMemo(() => {
    const coreCount = compass.coreCards.length;
    const famCount = families.length;
    const planCount = compass.strategyLinks.length;
    const fbCount = compass.feedbackEntries.length;

    const meaningR = inspectorOpen ? 78 : 72;

    // Group Core of Code cards by category in canonical order (Values -> Beliefs -> Paradigms -> Principles)
    const cardsByCat = new Map<string, typeof compass.coreCards>();
    for (const cat of sortedCategories) cardsByCat.set(cat.id, []);
    for (const c of compass.coreCards) {
      const bucket = cardsByCat.get(c.categoryId);
      if (bucket) bucket.push(c);
      else {
        const first = sortedCategories[0]?.id ?? c.categoryId;
        if (!cardsByCat.has(first)) cardsByCat.set(first, []);
        cardsByCat.get(first)!.push(c);
      }
    }

    const activeCatGroups = sortedCategories
      .map((cat, idx) => ({
        cat,
        tier: resolveCoreCategoryTier(cat, idx),
        cards: cardsByCat.get(cat.id) ?? [],
      }))
      .filter((g) => g.cards.length > 0)
      .sort((a, b) => a.tier - b.tier);

    // 4 concentric sub-rings radiating outward: Values (inner) -> Beliefs -> Paradigms -> Principles (outer)
    // Expand smoothly as the user zooms into the Core sun in Orbital mode.
    const coreSubStep = (inspectorOpen ? 48 : 44) + Math.round(zoomExpandKey * 86);
    const minSubRingBase =
      meaningR + (inspectorOpen ? 56 : 52) + Math.round(zoomExpandKey * 64);
    const coreSubRings: Array<{
      id: string;
      name: string;
      tier: number;
      r: number;
      count: number;
      labelAngleDeg: number;
      speedDegPerSec: number;
      dash: string | undefined;
      stroke: string;
      fillSoft: string;
    }> = [];

    let prevSubR = minSubRingBase - coreSubStep;
    activeCatGroups.forEach((group, groupIdx) => {
      const style = getCoreCategoryStyle(group.tier);
      const minForCards = Math.ceil((group.cards.length * 46) / (2 * Math.PI));
      const subR = Math.max(prevSubR + coreSubStep, minForCards);
      prevSubR = subR;
      const fanAngles = [-90, -68, -46, -24];
      coreSubRings.push({
        id: group.cat.id,
        name: group.cat.name,
        tier: group.tier,
        r: subR,
        count: group.cards.length,
        labelAngleDeg: fanAngles[groupIdx % fanAngles.length],
        speedDegPerSec: style.orbitSpeed,
        dash: style.orbitDash,
        stroke: style.stroke,
        fillSoft: style.fillSoft,
      });
    });

    const coreR =
      coreSubRings.length > 0
        ? coreSubRings[coreSubRings.length - 1].r +
          (inspectorOpen ? 28 : 24) +
          Math.round(zoomExpandKey * 36)
        : Math.max(
            (inspectorOpen ? 190 : 178) + Math.round(zoomExpandKey * 90),
            Math.ceil((Math.max(1, coreCount) * 52) / (2 * Math.PI)),
          );
    const starR = coreR + (inspectorOpen ? 116 : 108) + Math.round(zoomExpandKey * 22);
    const familyR = Math.max(
      starR + (inspectorOpen ? 132 : 126),
      Math.ceil((Math.max(1, famCount) * 84) / (2 * Math.PI)),
    );
    const planR = Math.max(
      familyR + (inspectorOpen ? 118 : 112),
      Math.ceil((Math.max(1, planCount) * 76) / (2 * Math.PI)),
    );
    const actionsR = planR + (inspectorOpen ? 112 : 106);
    const feedbackR = Math.max(
      actionsR + (inspectorOpen ? 106 : 100),
      Math.ceil(((fbCount + 2) * 74) / (2 * Math.PI)),
    );
    const bezelR = feedbackR + 62;
    const worldRadius = bezelR + 150;

    const nodes: MapNode[] = [];
    const nodeByKey = new Map<string, MapNode>();
    const edges: MapEdge[] = [];

    const pushNode = (n: MapNode) => {
      nodes.push(n);
      nodeByKey.set(n.key, n);
    };

    // 0. Center — Meaning of Life -> Happiness
    pushNode({
      key: "meaning",
      ring: "meaning",
      title: "Meaning Of Life",
      shortTitle: "Meaning",
      subtitle: "→ Happiness",
      layerLabel: "Center Core",
      hint: "Click To Open Full Page",
      inspectHint: "Click To Edit In Inspector",
      x: 0,
      y: 0,
      baseRadius: 0,
      angleDeg: -90,
      r: meaningR,
      color: "accent",
      selected: selection?.kind === "meaning" || inspectedNodeKey === "meaning",
      inspectTarget: { kind: "meaning" },
      onDirectClick: () => onSelect({ kind: "meaning" }),
    });

    // 1. Ring 1 — Core of Code (4 concentric sub-rings: Values inner -> Principles outer)
    const phaseOffsetsDeg = [-90, -55, -25, 10];
    activeCatGroups.forEach((group, groupIdx) => {
      const subRing = coreSubRings[groupIdx];
      const style = getCoreCategoryStyle(group.tier);
      const startPhase = phaseOffsetsDeg[groupIdx % phaseOffsetsDeg.length];

      group.cards.forEach((card, idx) => {
        const angle =
          group.cards.length === 1
            ? startPhase
            : startPhase + (idx / group.cards.length) * 360;
        const pt = polar(subRing.r, angle);
        const key = `card:${card.id}`;
        const catName = categoryById.get(card.categoryId)?.name ?? group.cat.name;
        pushNode({
          key,
          ring: "core",
          title: card.title,
          shortTitle: truncateText(card.title, 24),
          subtitle: catName,
          layerLabel: `Core Of Code · ${catName}`,
          hint: "Click To Inspect Card",
          inspectHint: "Click To Edit Card",
          x: pt.x,
          y: pt.y,
          baseRadius: subRing.r,
          angleDeg: angle,
          r: style.radius,
          color: "primary",
          coreCategoryId: group.cat.id,
          coreTier: group.tier,
          coreSubRingSpeed: style.orbitSpeed,
          selected:
            (selection?.kind === "code-card" && selection.id === card.id) ||
            inspectedNodeKey === key,
          inspectTarget: { kind: "code-card", id: card.id },
          onDirectClick: () => onSelect({ kind: "code-card", id: card.id }),
        });
        edges.push({
          id: `e-m-${card.id}`,
          from: "meaning",
          to: key,
          kind: "anchor",
          curvePull: 0,
        });
      });
    });

    // 2. Ring 2 — North Stars
    for (const key of NORTH_STAR_KEYS) {
      const star = compass.northStars[key];
      const angle = NORTH_STAR_ANGLES[key];
      const pt = polar(starR, angle);
      const nodeKey = `star:${key}`;
      let detail = "";
      if (key === "purpose") {
        const secs = star.sections?.length ?? 0;
        const bullets = countSectionBullets(star.sections);
        detail = `${secs} ${secs === 1 ? "section" : "sections"} · ${bullets} bullets`;
      } else if (key === "vision") {
        const photos = getSortedVisionPhotos(star.visionPhotos).length;
        detail = `${photos} ${photos === 1 ? "photo" : "photos"}`;
      } else {
        detail =
          star.missionMode === "note"
            ? hasRichContent(star.bodyHtml)
              ? "Rich page"
              : "Empty page"
            : `${star.sections?.length ?? 0} sections`;
      }

      pushNode({
        key: nodeKey,
        ring: "stars",
        title: NORTH_STAR_META[key].label,
        shortTitle: NORTH_STAR_META[key].label,
        subtitle: star.horizon.trim() || detail,
        layerLabel: "North Stars",
        hint:
          key === "vision"
            ? "Click To Open Vision Gallery"
            : "Click To Open Full Page",
        inspectHint: "Click To Edit In Inspector",
        x: pt.x,
        y: pt.y,
        baseRadius: starR,
        angleDeg: angle,
        r: 16,
        color: "accent",
        selected:
          (selection?.kind === "north-star" && selection.key === key) ||
          inspectedNodeKey === nodeKey,
        inspectTarget: { kind: "north-star", key },
        onDirectClick: () => onSelect({ kind: "north-star", key }),
      });

      edges.push({
        id: `e-m-s-${key}`,
        from: "meaning",
        to: nodeKey,
        kind: "anchor",
        curvePull: 0,
      });
    }

    // 3. Ring 3 — Systems / Domains
    families.forEach((fam, idx) => {
      const angle = -90 + 18 + (idx * 360) / Math.max(1, families.length);
      const pt = polar(familyR, angle);
      const st = familyStats.get(fam) ?? { skills: 0, active: 0 };
      const key = `family:${fam}`;
      pushNode({
        key,
        ring: "systems",
        title: fam,
        shortTitle: truncateText(fam, 24),
        subtitle: `${st.skills} skills`,
        layerLabel: "Systems & Domains",
        hint: "Click To Open Skill Tree",
        inspectHint: "Click To Inspect System",
        x: pt.x,
        y: pt.y,
        baseRadius: familyR,
        angleDeg: angle,
        r: 12.5,
        color: "secondary",
        selected: inspectedNodeKey === key,
        inspectTarget: { kind: "family", name: fam },
        onDirectClick: () => onJumpToFamily(fam, "skill-tree"),
      });
    });

    for (const card of compass.coreCards) {
      for (const fam of card.linkedFamilyNames) {
        if (nodeByKey.has(`family:${fam}`)) {
          edges.push({
            id: `e-cf-${card.id}-${fam}`,
            from: `card:${card.id}`,
            to: `family:${fam}`,
            kind: "link",
            curvePull: 0.22,
          });
        }
      }
    }

    for (const sk of NORTH_STAR_KEYS) {
      for (const fam of compass.northStars[sk].linkedFamilyNames) {
        if (nodeByKey.has(`family:${fam}`)) {
          edges.push({
            id: `e-sf-${sk}-${fam}`,
            from: `star:${sk}`,
            to: `family:${fam}`,
            kind: "link",
            curvePull: 0.18,
          });
        }
      }
    }

    // 4. Ring 4 — Goals, Objectives & Plans
    compass.strategyLinks.forEach((link, idx) => {
      const list = listById.get(link.listId);
      const stats = listStats.get(link.listId) ?? { total: 0, done: 0 };
      const angle =
        -90 + 36 + (idx * 360) / Math.max(1, compass.strategyLinks.length);
      const pt = polar(planR, angle);
      const key = `list:${link.listId}`;
      const label = list?.title || "Missing List";
      const roleLabel = STRATEGY_ROLE_META[link.role].label;
      pushNode({
        key,
        ring: "plans",
        title: label,
        shortTitle: truncateText(label, 24),
        subtitle: `${roleLabel} · ${stats.done}/${stats.total}`,
        layerLabel: `Goals & Plans · ${roleLabel}`,
        hint: list ? "Click To Open List" : "Click To Manage Strategies",
        inspectHint: "Click To Inspect Strategy",
        x: pt.x,
        y: pt.y,
        baseRadius: planR,
        angleDeg: angle,
        r: 11.5,
        color: "accent",
        planRole: link.role,
        selected: selection?.kind === "strategies" || inspectedNodeKey === key,
        inspectTarget: { kind: "list", id: link.listId },
        onDirectClick: () =>
          list ? onJumpToList(list.id) : onSelect({ kind: "strategies" }),
      });
    });

    for (const sk of NORTH_STAR_KEYS) {
      for (const lid of compass.northStars[sk].linkedListIds) {
        if (nodeByKey.has(`list:${lid}`)) {
          edges.push({
            id: `e-sl-${sk}-${lid}`,
            from: `star:${sk}`,
            to: `list:${lid}`,
            kind: "link",
            curvePull: 0.25,
          });
        }
      }
    }

    // 5. Ring 5 — Actions & Outcomes
    const actionStations: Array<{
      id: "focus" | "timeline" | "achievements";
      label: string;
      short: string;
      angle: number;
      count: number;
      unit: string;
    }> = [
      {
        id: "focus",
        label: "Focus Actions",
        short: "Focus",
        angle: -30,
        count: focusCount,
        unit: "active",
      },
      {
        id: "timeline",
        label: "Timeline Logs",
        short: "Timeline",
        angle: 90,
        count: recentLogsCount,
        unit: "logs",
      },
      {
        id: "achievements",
        label: "Outcomes & Proof",
        short: "Outcomes",
        angle: 210,
        count: achievementsCount,
        unit: "proof",
      },
    ];

    for (const act of actionStations) {
      const pt = polar(actionsR, act.angle);
      const key = `action:${act.id}`;
      pushNode({
        key,
        ring: "actions",
        title: act.label,
        shortTitle: act.short,
        subtitle: `${act.count} ${act.unit}`,
        layerLabel: "Actions & Outcomes",
        hint: `Click To Open ${act.short}`,
        inspectHint: "Click To Inspect Layer",
        x: pt.x,
        y: pt.y,
        baseRadius: actionsR,
        angleDeg: act.angle,
        r: 14,
        color: "evergreen",
        actionId: act.id,
        selected: inspectedNodeKey === key,
        inspectTarget: { kind: "action", id: act.id },
        onDirectClick: () => onJumpToView(act.id),
      });
    }

    // 6. Ring 6 — Feedback Loop (outermost ring reserving South arc for portal)
    if (fbCount > 0) {
      const startDeg = 122;
      const spanDeg = 296;
      compass.feedbackEntries.forEach((fb, idx) => {
        const angle = startDeg + ((idx + 0.5) / fbCount) * spanDeg;
        const pt = polar(feedbackR, angle);
        const key = `feedback:${fb.id}`;
        const routeLabels = fb.routes
          .map((r) => FEEDBACK_ROUTE_META[r].shortLabel)
          .join(", ");
        pushNode({
          key,
          ring: "feedback",
          title: fb.title,
          shortTitle: truncateText(fb.title, 22),
          subtitle: fb.resolved ? "Resolved" : routeLabels || "Open feedback",
          layerLabel: fb.resolved ? "Feedback Loop · Resolved" : "Feedback Loop",
          hint: "Click To Inspect Feedback",
          inspectHint: "Click To Edit Feedback",
          x: pt.x,
          y: pt.y,
          baseRadius: feedbackR,
          angleDeg: angle,
          r: 7.5,
          color: fb.resolved ? "muted" : "evergreen",
          resolved: fb.resolved,
          selected:
            (selection?.kind === "feedback" && selection.id === fb.id) ||
            inspectedNodeKey === key,
          inspectTarget: { kind: "feedback", id: fb.id },
          onDirectClick: () => onSelect({ kind: "feedback", id: fb.id }),
        });

        if (fb.targetFamily && nodeByKey.has(`family:${fb.targetFamily}`)) {
          edges.push({
            id: `e-fbf-${fb.id}`,
            from: key,
            to: `family:${fb.targetFamily}`,
            kind: "feedback",
            curvePull: 0.34,
          });
        }
        if (fb.targetListId && nodeByKey.has(`list:${fb.targetListId}`)) {
          edges.push({
            id: `e-fbl-${fb.id}`,
            from: key,
            to: `list:${fb.targetListId}`,
            kind: "feedback",
            curvePull: 0.3,
          });
        }
        if (fb.routes.includes("revise-action")) {
          edges.push({
            id: `e-fba-${fb.id}`,
            from: key,
            to: "action:focus",
            kind: "feedback",
            curvePull: 0.2,
          });
        }
      });
    }

    const pPt = polar(starR, NORTH_STAR_ANGLES.purpose);
    const vPt = polar(starR, NORTH_STAR_ANGLES.vision);
    const mPt = polar(starR, NORTH_STAR_ANGLES.mission);
    const starTriangle = `${pPt.x.toFixed(1)},${pPt.y.toFixed(1)} ${vPt.x.toFixed(1)},${vPt.y.toFixed(1)} ${mPt.x.toFixed(1)},${mPt.y.toFixed(1)}`;

    return {
      radii: { meaningR, coreR, starR, familyR, planR, actionsR, feedbackR, bezelR },
      worldRadius,
      nodes,
      nodeByKey,
      edges,
      coreSubRings,
      starTriangle,
    };
  }, [
    compass,
    sortedCategories,
    categoryById,
    families,
    familyStats,
    listById,
    listStats,
    focusCount,
    recentLogsCount,
    achievementsCount,
    selection,
    inspectorOpen,
    inspectedNodeKey,
    zoomExpandKey,
    onSelect,
    onJumpToFamily,
    onJumpToList,
    onJumpToView,
  ]);

  const adjacency = useMemo(() => {
    const map = new Map<string, Set<string>>();
    const connect = (a: string, b: string) => {
      if (!map.has(a)) map.set(a, new Set([a]));
      if (!map.has(b)) map.set(b, new Set([b]));
      map.get(a)!.add(b);
      map.get(b)!.add(a);
    };
    for (const e of graph.edges) connect(e.from, e.to);
    return map;
  }, [graph.edges]);

  const isFeedbackInspected =
    inspectorOpen &&
    ((inspectTarget?.kind === "ring" && inspectTarget.ring === "feedback") ||
      inspectTarget?.kind === "feedback");
  const portalActive = portalHovered || isFeedbackInspected;

  // Top-down vertical strata layout geometry (Constellation mode)
  const strataLayout = useMemo(() => {
    const coreNodes = graph.nodes.filter((n) => n.ring === "core");
    const starNodes = graph.nodes.filter((n) => n.ring === "stars");
    const systemNodes = graph.nodes.filter((n) => n.ring === "systems");
    const planNodes = graph.nodes.filter((n) => n.ring === "plans");
    const actionNodes = graph.nodes.filter((n) => n.ring === "actions");
    const feedbackNodes = graph.nodes.filter((n) => n.ring === "feedback");

    // Split Core nodes into stacked horizontal sub-rows by category (Values -> Beliefs -> Paradigms -> Principles)
    const coreGroupsByCat = new Map<string, MapNode[]>();
    for (const n of coreNodes) {
      const catId = n.coreCategoryId ?? "default";
      if (!coreGroupsByCat.has(catId)) coreGroupsByCat.set(catId, []);
      coreGroupsByCat.get(catId)!.push(n);
    }

    const coreSubRowsRaw = graph.coreSubRings
      .map((sr) => ({
        id: sr.id,
        name: sr.name,
        tier: sr.tier,
        stroke: sr.stroke,
        nodes: coreGroupsByCat.get(sr.id) ?? [],
      }))
      .filter((r) => r.nodes.length > 0);

    const maxCoreRowCount = coreSubRowsRaw.reduce(
      (max, row) => Math.max(max, row.nodes.length),
      1,
    );

    const maxCount = Math.max(
      1,
      maxCoreRowCount,
      systemNodes.length,
      planNodes.length,
      feedbackNodes.length,
    );
    const spanWidth = Math.max(820, Math.min(1640, maxCount * 124));
    const halfSpan = spanWidth / 2;
    const labelMarginLeft = 185;
    const worldWidth = spanWidth + labelMarginLeft * 2 + 120;

    // Build dynamic Y coordinates giving Core 4 comfortable stacked sub-rows
    const subRowGap = 68;
    const coreTopY = -360;
    const coreSubRowCount = Math.max(1, coreSubRowsRaw.length);
    const coreBandHeight = (coreSubRowCount - 1) * subRowGap;
    const coreBottomY = coreTopY + coreBandHeight;
    const coreMidY = (coreTopY + coreBottomY) / 2;

    const meaningY = coreTopY - 145;
    const starsY = coreBottomY + 122;
    const systemsY = starsY + 148;
    const plansY = systemsY + 148;
    const actionsY = plansY + 148;
    const feedbackY = actionsY + 138;
    const portalPos = { x: 0, y: feedbackY + 122 };
    const worldHeight = Math.max(1380, portalPos.y - meaningY + 260);
    // Re-center vertically around 0
    const yShift = -(meaningY + portalPos.y) / 2;
    const mY = meaningY + yShift;
    const cTopY = coreTopY + yShift;
    const cBottomY = coreBottomY + yShift;
    const cMidY = coreMidY + yShift;
    const stY = starsY + yShift;
    const syY = systemsY + yShift;
    const plY = plansY + yShift;
    const acY = actionsY + yShift;
    const fbY = feedbackY + yShift;
    const pPos = { x: 0, y: portalPos.y + yShift };

    const coreSubRows = coreSubRowsRaw.map((row, idx) => ({
      ...row,
      y: cTopY + idx * subRowGap,
    }));

    const strataDefs: Array<{
      key: MapRingKey;
      label: string;
      y: number;
      bandTop?: number;
      bandBottom?: number;
      colorVar: string;
      nodes: MapNode[];
    }> = [
      { key: "meaning", label: "Meaning", y: mY, colorVar: "var(--map-accent)", nodes: [] },
      {
        key: "core",
        label: "Core of Code",
        y: cMidY,
        bandTop: cTopY - 30,
        bandBottom: cBottomY + 34,
        colorVar: "var(--map-text-primary)",
        nodes: coreNodes,
      },
      { key: "stars", label: "North Stars", y: stY, colorVar: "var(--map-accent)", nodes: starNodes },
      { key: "systems", label: "Systems", y: syY, colorVar: "var(--map-text-secondary)", nodes: systemNodes },
      { key: "plans", label: "Goals & Plans", y: plY, colorVar: "var(--map-accent)", nodes: planNodes },
      { key: "actions", label: "Actions", y: acY, colorVar: "var(--map-evergreen)", nodes: actionNodes },
      { key: "feedback", label: "Feedback", y: fbY, colorVar: "var(--map-evergreen)", nodes: feedbackNodes },
    ];

    const posByKey = new Map<string, { x: number; y: number; staggerBelow: number }>();
    posByKey.set("meaning", { x: 0, y: mY, staggerBelow: 0 });

    // Place Core nodes along their respective category sub-row
    for (const row of coreSubRows) {
      const count = row.nodes.length;
      if (count === 0) continue;
      const usableHalf = Math.min(halfSpan - 44, Math.max(220, (count - 1) * 95));
      row.nodes.forEach((n, idx) => {
        const x =
          count === 1
            ? 0
            : -usableHalf + (idx / (count - 1)) * (usableHalf * 2);
        posByKey.set(n.key, {
          x,
          y: row.y,
          staggerBelow: 0,
        });
      });
    }

    // Place all other strata
    for (const s of strataDefs) {
      if (s.key === "meaning" || s.key === "core") continue;
      const count = s.nodes.length;
      if (count === 0) continue;
      const usableHalf =
        s.key === "stars" || s.key === "actions"
          ? Math.min(halfSpan * 0.62, 300)
          : halfSpan - 36;
      const needsStagger = count > 8;
      s.nodes.forEach((n, idx) => {
        const x =
          count === 1
            ? 0
            : -usableHalf + (idx / (count - 1)) * (usableHalf * 2);
        const staggerY = needsStagger ? (idx % 2 === 0 ? -10 : 12) : 0;
        posByKey.set(n.key, {
          x,
          y: s.y + staggerY,
          staggerBelow: needsStagger && idx % 2 === 1 ? 10 : 0,
        });
      });
    }

    // Graceful sweeping upward arcs from the bottom Feedback Portal back to every stratum
    const returnArcs = [
      {
        id: "cs-act",
        tx: 0,
        ty: acY + 22,
        d: `M 0 ${pPos.y - 16} Q ${halfSpan * 0.08} ${(pPos.y + acY) / 2} 0 ${acY + 22}`,
        delayMs: 0,
        durationMs: 600,
      },
      {
        id: "cs-plan-l",
        tx: -halfSpan + 12,
        ty: plY,
        d: `M -12 ${pPos.y - 12} C ${-halfSpan * 0.86} ${pPos.y - 45}, ${-halfSpan - 58} ${(pPos.y + plY) / 2}, ${-halfSpan + 12} ${plY}`,
        delayMs: 120,
        durationMs: 780,
      },
      {
        id: "cs-plan-r",
        tx: halfSpan - 12,
        ty: plY,
        d: `M 12 ${pPos.y - 12} C ${halfSpan * 0.86} ${pPos.y - 45}, ${halfSpan + 58} ${(pPos.y + plY) / 2}, ${halfSpan - 12} ${plY}`,
        delayMs: 120,
        durationMs: 780,
      },
      {
        id: "cs-sys-l",
        tx: -halfSpan + 12,
        ty: syY,
        d: `M -14 ${pPos.y - 12} C ${-halfSpan * 1.04} ${pPos.y - 85}, ${-halfSpan - 82} ${(pPos.y + syY) / 2}, ${-halfSpan + 12} ${syY}`,
        delayMs: 220,
        durationMs: 880,
      },
      {
        id: "cs-sys-r",
        tx: halfSpan - 12,
        ty: syY,
        d: `M 14 ${pPos.y - 12} C ${halfSpan * 1.04} ${pPos.y - 85}, ${halfSpan + 82} ${(pPos.y + syY) / 2}, ${halfSpan - 12} ${syY}`,
        delayMs: 220,
        durationMs: 880,
      },
      {
        id: "cs-star-l",
        tx: -halfSpan + 18,
        ty: stY,
        d: `M -16 ${pPos.y - 12} C ${-halfSpan * 1.16} ${pPos.y - 135}, ${-halfSpan - 102} ${(pPos.y + stY) / 2}, ${-halfSpan + 18} ${stY}`,
        delayMs: 320,
        durationMs: 960,
      },
      {
        id: "cs-star-r",
        tx: halfSpan - 18,
        ty: stY,
        d: `M 16 ${pPos.y - 12} C ${halfSpan * 1.16} ${pPos.y - 135}, ${halfSpan + 102} ${(pPos.y + stY) / 2}, ${halfSpan - 18} ${stY}`,
        delayMs: 320,
        durationMs: 960,
      },
      {
        id: "cs-core-l",
        tx: -halfSpan + 24,
        ty: cMidY,
        d: `M -18 ${pPos.y - 12} C ${-halfSpan * 1.24} ${pPos.y - 185}, ${-halfSpan - 122} ${(pPos.y + cMidY) / 2}, ${-halfSpan + 24} ${cMidY}`,
        delayMs: 420,
        durationMs: 1040,
      },
      {
        id: "cs-core-r",
        tx: halfSpan - 24,
        ty: cMidY,
        d: `M 18 ${pPos.y - 12} C ${halfSpan * 1.24} ${pPos.y - 185}, ${halfSpan + 122} ${(pPos.y + cMidY) / 2}, ${halfSpan - 24} ${cMidY}`,
        delayMs: 420,
        durationMs: 1040,
      },
    ];

    return {
      strata: strataDefs,
      coreSubRows,
      posByKey,
      halfSpan,
      worldWidth,
      worldHeight,
      meaningY: mY,
      portalPos: pPos,
      returnArcs,
    };
  }, [graph.nodes, graph.coreSubRings]);

  const activeNodeKey = hoveredKey ?? inspectedNodeKey;
  const activeNode = activeNodeKey
    ? graph.nodeByKey.get(activeNodeKey) ?? null
    : null;

  const activeNodeKeyRef = useRef<string | null>(null);
  activeNodeKeyRef.current = activeNodeKey;

  const speedCssMult =
    animSpeed === "slow" ? 1.65 : animSpeed === "brisk" ? 0.56 : 1;
  const orbitSpeedMult =
    animSpeed === "slow" ? 0.6 : animSpeed === "brisk" ? 1.85 : 1;

  const isAnimated = motionMode !== "off";
  const ringDriftOn =
    isAnimated && (ringFlowMode === "drift" || ringFlowMode === "both");
  const ringPulseOn =
    isAnimated && (ringFlowMode === "pulse" || ringFlowMode === "both");

  const ambientStars = useMemo(() => {
    const out: Array<{
      id: number;
      x: number;
      y: number;
      r: number;
      dur: number;
      delay: number;
      accent: boolean;
      cross: boolean;
    }> = [];
    let s = 133791;
    const rand = () => {
      s = (Math.imul(1664525, s) + 1013904223) >>> 0;
      return s / 4294967296;
    };
    const starCount = isMobile ? 26 : 78;
    for (let i = 0; i < starCount; i += 1) {
      out.push({
        id: i,
        x: Math.round((rand() * 2 - 1) * 960),
        y: Math.round((rand() * 2 - 1) * 860),
        r: Number((0.9 + rand() * 1.65).toFixed(2)),
        dur: Number((3.0 + rand() * 4.2).toFixed(2)),
        delay: Number((rand() * 5.2).toFixed(2)),
        accent: i % 7 === 0,
        cross: !isMobile && i % 13 === 0,
      });
    }
    return out;
  }, [isMobile]);

  const effectiveRing: MapRingKey | null = activeNode?.ring
    ?? hoveredRing
    ?? (portalHovered ? "feedback" : null)
    ?? inspectedRing
    ?? (inspectedNodeKey ? graph.nodeByKey.get(inspectedNodeKey)?.ring ?? null : null)
    ?? (isFeedbackInspected ? "feedback" : null);

  const connectedKeys = useMemo(() => {
    if (!activeNodeKey) return null;
    return adjacency.get(activeNodeKey) ?? new Set([activeNodeKey]);
  }, [activeNodeKey, adjacency]);

  const fitToViewport = useCallback(
    (
      w = viewport.width,
      h = viewport.height,
      enlarged = inspectorOpen,
      layout = mapLayout,
    ) => {
      if (w <= 0 || h <= 0) return;
      if (layout === "constellation") {
        const padding = enlarged ? 32 : 48;
        const baseScale = Math.min(
          (w - padding) / (strataLayout.worldWidth - 60),
          (h - padding) / (strataLayout.worldHeight - 40),
        );
        const scale = Number(Math.min(1.15, Math.max(0.28, baseScale)).toFixed(3));
        stopInertia(false);
        isGesturingRef.current = false;
        activePointersRef.current.clear();
        dragStateRef.current.active = false;
        pinchRef.current.active = false;
        liveZoomRef.current = scale;
        livePanRef.current = { x: 0, y: 0 };
        applyLiveViewBox(0, 0, scale);
        setZoom(scale);
        setPan({ x: 0, y: 0 });
        return;
      }
      const padding = enlarged ? 20 : 36;
      const diameter = (graph.radii.bezelR + (enlarged ? 58 : 92)) * 2;
      const baseScale = Math.min((w - padding) / diameter, (h - padding) / diameter);
      const scale = Number(
        Math.min(1.25, Math.max(0.32, enlarged ? baseScale * 1.12 : baseScale)).toFixed(3),
      );
      stopInertia(false);
      isGesturingRef.current = false;
      activePointersRef.current.clear();
      dragStateRef.current.active = false;
      pinchRef.current.active = false;
      liveZoomRef.current = scale;
      livePanRef.current = { x: 0, y: 0 };
      applyLiveViewBox(0, 0, scale);
      setZoom(scale);
      setPan({ x: 0, y: 0 });
    },
    [
      viewport.width,
      viewport.height,
      graph.radii.bezelR,
      inspectorOpen,
      mapLayout,
      strataLayout.worldWidth,
      strataLayout.worldHeight,
      stopInertia,
      applyLiveViewBox,
    ],
  );

  const fitToViewportRef = useRef(fitToViewport);
  fitToViewportRef.current = fitToViewport;

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (!rect) return;
      setViewport({ width: rect.width, height: rect.height });
      if (!hasAutoFittedRef.current && rect.width > 40 && rect.height > 40) {
        hasAutoFittedRef.current = true;
        fitToViewportRef.current(rect.width, rect.height, inspectorOpen, mapLayout);
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [inspectorOpen, mapLayout]);

  // Gently re-fit constellation when 2-pane Inspector or layout mode toggles
  const prevInspectorRef = useRef(inspectorOpen);
  const prevLayoutRef = useRef(mapLayout);
  useEffect(() => {
    if (
      prevInspectorRef.current !== inspectorOpen ||
      prevLayoutRef.current !== mapLayout
    ) {
      prevInspectorRef.current = inspectorOpen;
      prevLayoutRef.current = mapLayout;
      const id = window.requestAnimationFrame(() => {
        const rect = containerRef.current?.getBoundingClientRect();
        if (rect && rect.width > 40 && rect.height > 40) {
          fitToViewportRef.current(rect.width, rect.height, inspectorOpen, mapLayout);
        }
      });
      return () => window.cancelAnimationFrame(id);
    }
  }, [inspectorOpen, mapLayout]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();
      stopInertia(false);
      isGesturingRef.current = false;

      const rect = el.getBoundingClientRect();
      const cx = e.clientX - rect.left - rect.width / 2;
      const cy = e.clientY - rect.top - rect.height / 2;
      const prevZoom = Number.isFinite(liveZoomRef.current)
        ? Math.max(0.1, liveZoomRef.current)
        : 0.68;
      const prevPan = {
        x: Number.isFinite(livePanRef.current.x) ? livePanRef.current.x : 0,
        y: Number.isFinite(livePanRef.current.y) ? livePanRef.current.y : 0,
      };

      // Normalize wheel delta cleanly across mouse wheels and trackpad pinch (ctrlKey)
      const deltaNorm =
        e.deltaMode === 1 ? e.deltaY * 16 : e.deltaMode === 2 ? e.deltaY * 320 : e.deltaY;
      const sensitivity = e.ctrlKey ? 0.0085 : 0.0018;
      const clampedDelta = Math.max(-180, Math.min(180, deltaNorm));
      const factor = Math.exp(-clampedDelta * sensitivity);
      const nextZoom = Number(Math.min(2.4, Math.max(0.3, prevZoom * factor)).toFixed(4));
      const ratio = nextZoom / prevZoom;
      const nextPan = {
        x: cx - (cx - prevPan.x) * ratio,
        y: cy - (cy - prevPan.y) * ratio,
      };

      if (!Number.isFinite(nextZoom) || !Number.isFinite(nextPan.x) || !Number.isFinite(nextPan.y)) {
        return;
      }

      liveZoomRef.current = nextZoom;
      livePanRef.current = nextPan;
      applyLiveViewBox(nextPan.x, nextPan.y, nextZoom);
      setZoom(nextZoom);
      setPan(nextPan);
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length >= 2) {
        e.preventDefault();
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      // Prevent mobile Chrome/Safari pull-to-refresh or rubber-band bounce inside map canvas
      e.preventDefault();
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (e.touches.length === 0 && activePointersRef.current.size > 0) {
        resetAllPointers();
      }
    };

    const onWindowBlur = () => {
      resetAllPointers();
    };

    el.addEventListener("wheel", onWheel, { passive: false });
    el.addEventListener("touchstart", onTouchStart, { passive: false });
    el.addEventListener("touchmove", onTouchMove, { passive: false });
    el.addEventListener("touchend", onTouchEnd, { passive: true });
    el.addEventListener("touchcancel", onTouchEnd, { passive: true });
    window.addEventListener("blur", onWindowBlur);
    return () => {
      el.removeEventListener("wheel", onWheel);
      el.removeEventListener("touchstart", onTouchStart);
      el.removeEventListener("touchmove", onTouchMove);
      el.removeEventListener("touchend", onTouchEnd);
      el.removeEventListener("touchcancel", onTouchEnd);
      window.removeEventListener("blur", onWindowBlur);
    };
  }, [applyLiveViewBox, resetAllPointers, stopInertia]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const isMouse = e.pointerType === "mouse";
    if (isMouse && e.button !== 0) return;

    const wasGliding = inertiaRafRef.current !== 0;
    stopInertia(false);
    if (wasGliding) {
      isGesturingRef.current = false;
    }

    // Track ONLY touch/pen pointers for pinch-to-zoom so a stale mouse pointer can NEVER cause ghost pinch!
    if (!isMouse) {
      activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (activePointersRef.current.size >= 2) {
        const pts = Array.from(activePointersRef.current.values());
        const p1 = pts[0];
        const p2 = pts[1];
        const rect = containerRef.current?.getBoundingClientRect();
        const midX = (p1.x + p2.x) / 2;
        const midY = (p1.y + p2.y) / 2;
        const relX = rect ? midX - rect.left - rect.width / 2 : 0;
        const relY = rect ? midY - rect.top - rect.height / 2 : 0;
        const curZ = Math.max(0.1, liveZoomRef.current || 0.68);
        const curP = livePanRef.current;

        pinchRef.current = {
          active: true,
          wasPinch: true,
          startDist: Math.max(12, Math.hypot(p2.x - p1.x, p2.y - p1.y)),
          startZoom: curZ,
          worldFocalX: (relX - curP.x) / curZ,
          worldFocalY: (relY - curP.y) / curZ,
        };
        dragStateRef.current.active = false;
        isGesturingRef.current = true;
        suppressClickRef.current = true;
        setIsDragging(true);
        return;
      }
    }

    // Single finger / mouse pan
    const now = performance.now();
    dragStateRef.current = {
      active: true,
      pointerId: e.pointerId,
      pointerType: e.pointerType,
      startX: e.clientX,
      startY: e.clientY,
      originX: livePanRef.current.x,
      originY: livePanRef.current.y,
      moved: false,
    };
    velocityRef.current = { vx: 0, vy: 0, lastX: e.clientX, lastY: e.clientY, lastTs: now };
    pinchRef.current.wasPinch = false;
    suppressClickRef.current = false;
  };

  const finishSingleDrag = (pointerId: number) => {
    const wasDragging = dragStateRef.current.moved;
    dragStateRef.current.active = false;
    dragStateRef.current.moved = false;
    try {
      if (containerRef.current?.hasPointerCapture?.(pointerId)) {
        containerRef.current.releasePointerCapture(pointerId);
      }
    } catch {
      // ignore if already released
    }

    if (!wasDragging) {
      isGesturingRef.current = false;
      setIsDragging(false);
      return;
    }

    setIsDragging(false);
    const stale = performance.now() - velocityRef.current.lastTs > 90;
    let vx = stale ? 0 : Math.max(-1.8, Math.min(1.8, velocityRef.current.vx));
    let vy = stale ? 0 : Math.max(-1.8, Math.min(1.8, velocityRef.current.vy));
    const speed = Math.hypot(vx, vy);

    if (speed > 0.08) {
      let lastTs = performance.now();
      const glide = (now: number) => {
        const dt = Math.min(32, Math.max(1, now - lastTs));
        lastTs = now;
        const decay = Math.pow(0.91, dt / 16.67);
        vx *= decay;
        vy *= decay;
        livePanRef.current = {
          x: livePanRef.current.x + vx * dt,
          y: livePanRef.current.y + vy * dt,
        };
        applyLiveViewBox(livePanRef.current.x, livePanRef.current.y, liveZoomRef.current);

        if (Math.hypot(vx, vy) > 0.025) {
          inertiaRafRef.current = window.requestAnimationFrame(glide);
        } else {
          inertiaRafRef.current = 0;
          isGesturingRef.current = false;
          setPan({ ...livePanRef.current });
        }
      };
      inertiaRafRef.current = window.requestAnimationFrame(glide);
    } else {
      isGesturingRef.current = false;
      setPan({ ...livePanRef.current });
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const isMouse = e.pointerType === "mouse";

    // Auto-recover if mouse button was released outside the iframe / window
    if (isMouse && dragStateRef.current.active && (e.buttons & 1) === 0) {
      finishSingleDrag(e.pointerId);
      return;
    }

    if (!isMouse && activePointersRef.current.has(e.pointerId)) {
      activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    // Focal-point pinch-to-zoom (direct 60fps SVG viewBox update — zero React re-renders!)
    if (pinchRef.current.active && activePointersRef.current.size >= 2) {
      const pts = Array.from(activePointersRef.current.values());
      const p1 = pts[0];
      const p2 = pts[1];
      const curDist = Math.max(12, Math.hypot(p2.x - p1.x, p2.y - p1.y));
      const nextZoom = Math.min(
        2.4,
        Math.max(0.3, pinchRef.current.startZoom * (curDist / pinchRef.current.startDist)),
      );
      const rect = containerRef.current?.getBoundingClientRect();
      const midX = (p1.x + p2.x) / 2;
      const midY = (p1.y + p2.y) / 2;
      const relX = rect ? midX - rect.left - rect.width / 2 : 0;
      const relY = rect ? midY - rect.top - rect.height / 2 : 0;
      const nextPanX = relX - pinchRef.current.worldFocalX * nextZoom;
      const nextPanY = relY - pinchRef.current.worldFocalY * nextZoom;

      if (Number.isFinite(nextZoom) && Number.isFinite(nextPanX) && Number.isFinite(nextPanY)) {
        liveZoomRef.current = nextZoom;
        livePanRef.current = { x: nextPanX, y: nextPanY };
        applyLiveViewBox(nextPanX, nextPanY, nextZoom);
      }
      return;
    }

    const d = dragStateRef.current;
    if (!d.active || d.pointerId !== e.pointerId) return;
    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;
    if (!d.moved && Math.hypot(dx, dy) > 5) {
      d.moved = true;
      isGesturingRef.current = true;
      suppressClickRef.current = true;
      setIsDragging(true);
      // Only capture mouse drags so multi-touch never steals a second thumb's pointer stream
      if (isMouse) {
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // ignore if unsupported
        }
      }
    }
    if (d.moved) {
      const nextX = d.originX + dx;
      const nextY = d.originY + dy;
      livePanRef.current = { x: nextX, y: nextY };
      applyLiveViewBox(nextX, nextY, liveZoomRef.current);

      const now = performance.now();
      const dt = now - velocityRef.current.lastTs;
      if (dt > 4) {
        const rawVx = (e.clientX - velocityRef.current.lastX) / dt;
        const rawVy = (e.clientY - velocityRef.current.lastY) / dt;
        velocityRef.current.vx = velocityRef.current.vx * 0.35 + rawVx * 0.65;
        velocityRef.current.vy = velocityRef.current.vy * 0.35 + rawVy * 0.65;
        velocityRef.current.lastX = e.clientX;
        velocityRef.current.lastY = e.clientY;
        velocityRef.current.lastTs = now;
      }
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const isMouse = e.pointerType === "mouse";

    if (isMouse) {
      if (dragStateRef.current.active && dragStateRef.current.pointerId === e.pointerId) {
        finishSingleDrag(e.pointerId);
      } else {
        setIsDragging(false);
      }
      return;
    }

    activePointersRef.current.delete(e.pointerId);

    // Transition smoothly from 2-thumb pinch back to 1-thumb pan with zero jump
    if (pinchRef.current.active && activePointersRef.current.size === 1) {
      pinchRef.current.active = false;
      const [remId, remPt] = Array.from(activePointersRef.current.entries())[0];
      dragStateRef.current = {
        active: true,
        pointerId: remId,
        pointerType: e.pointerType,
        startX: remPt.x,
        startY: remPt.y,
        originX: livePanRef.current.x,
        originY: livePanRef.current.y,
        moved: true,
      };
      velocityRef.current = { vx: 0, vy: 0, lastX: remPt.x, lastY: remPt.y, lastTs: performance.now() };
      return;
    }

    // All fingers lifted — settle state & semantic zoom (or glide smoothly with inertia!)
    if (activePointersRef.current.size === 0) {
      const wasPinch = pinchRef.current.wasPinch;
      pinchRef.current.active = false;
      pinchRef.current.wasPinch = false;

      if (wasPinch) {
        dragStateRef.current.active = false;
        dragStateRef.current.moved = false;
        isGesturingRef.current = false;
        setIsDragging(false);
        const settledZoom = Number(Math.min(2.4, Math.max(0.3, liveZoomRef.current)).toFixed(3));
        const settledPan = { ...livePanRef.current };
        liveZoomRef.current = settledZoom;
        applyLiveViewBox(settledPan.x, settledPan.y, settledZoom);
        setZoom(settledZoom);
        setPan(settledPan);
        return;
      }

      if (dragStateRef.current.active) {
        finishSingleDrag(e.pointerId);
      }
    }
  };

  const stepZoom = (multiplier: number) => {
    stopInertia(false);
    isGesturingRef.current = false;
    const prevZoom = Number.isFinite(liveZoomRef.current) ? liveZoomRef.current : zoom;
    const nextZoom = Number(Math.min(2.4, Math.max(0.3, prevZoom * multiplier)).toFixed(3));
    const ratio = prevZoom > 0 ? nextZoom / prevZoom : 1;
    const nextPan = {
      x: (Number.isFinite(livePanRef.current.x) ? livePanRef.current.x : pan.x) * ratio,
      y: (Number.isFinite(livePanRef.current.y) ? livePanRef.current.y : pan.y) * ratio,
    };
    liveZoomRef.current = nextZoom;
    livePanRef.current = nextPan;
    applyLiveViewBox(nextPan.x, nextPan.y, nextZoom);
    setZoom(nextZoom);
    setPan(nextPan);
  };

  const bezelTicks = useMemo(() => {
    const items: Array<{
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      major: boolean;
      deg: number;
    }> = [];
    const r = graph.radii.bezelR;
    for (let deg = 0; deg < 360; deg += 5) {
      const major = deg % 45 === 0;
      const mid = deg % 15 === 0;
      const len = major ? 12 : mid ? 7 : 3.5;
      const p1 = polar(r - len, deg);
      const p2 = polar(r, deg);
      items.push({ x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y, major, deg });
    }
    return items;
  }, [graph.radii.bezelR]);

  const { meaningR, coreR, starR, familyR, planR, actionsR, feedbackR, bezelR } =
    graph.radii;
  const meaningNode = graph.nodeByKey.get("meaning")!;
  const isFull = labelMode === "full";

  // Native SVG viewBox pan/zoom keeps every vector line, icon, and text label razor sharp at all zoom levels
  const rawZoom = isGesturingRef.current ? liveZoomRef.current : zoom;
  const rawPan = isGesturingRef.current ? livePanRef.current : pan;
  const safeZoom = Number.isFinite(rawZoom) ? Math.max(0.1, rawZoom) : 0.68;
  const safePanX = Number.isFinite(rawPan.x) ? rawPan.x : 0;
  const safePanY = Number.isFinite(rawPan.y) ? rawPan.y : 0;
  const vpW = Math.max(1, viewport.width || 900);
  const vpH = Math.max(1, viewport.height || 680);
  const vbW = vpW / safeZoom;
  const vbH = vpH / safeZoom;
  const vbX = -safePanX / safeZoom - vbW / 2;
  const vbY = -safePanY / safeZoom - vbH / 2;
  const dynamicViewBox = `${vbX.toFixed(2)} ${vbY.toFixed(2)} ${vbW.toFixed(2)} ${vbH.toFixed(2)}`;

  const portalArcs = useMemo(() => {
    const startX = 0;
    const startY = feedbackR - 14;
    const mkArc = (
      id: string,
      tx: number,
      ty: number,
      cx: number,
      cy: number,
      delayMs: number,
      durationMs: number,
    ) => ({
      id,
      tx,
      ty,
      d: `M ${startX.toFixed(1)} ${startY.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${tx.toFixed(1)} ${ty.toFixed(1)}`,
      delayMs,
      durationMs,
    });

    const tlPt = polar(actionsR, 90);
    const focPt = polar(actionsR, -30);
    const outPt = polar(actionsR, 210);
    const planL = polar(planR, 140);
    const planRgt = polar(planR, 40);
    const famL = polar(familyR, 166);
    const famRgt = polar(familyR, 14);
    const starVis = polar(starR, NORTH_STAR_ANGLES.vision);
    const starMis = polar(starR, NORTH_STAR_ANGLES.mission);
    const starPur = polar(starR, NORTH_STAR_ANGLES.purpose);
    const coreL = polar(coreR, 128);
    const coreRgt = polar(coreR, 52);

    return [
      mkArc("p-act-t", tlPt.x, tlPt.y + 18, 0, (startY + tlPt.y) / 2, 0, 620),
      mkArc(
        "p-act-o",
        outPt.x + 6,
        outPt.y + 14,
        -feedbackR * 0.56,
        feedbackR * 0.52,
        60,
        740,
      ),
      mkArc(
        "p-act-f",
        focPt.x - 6,
        focPt.y + 14,
        feedbackR * 0.56,
        feedbackR * 0.52,
        60,
        740,
      ),
      mkArc(
        "p-plan-l",
        planL.x,
        planL.y,
        -feedbackR * 0.36,
        feedbackR * 0.68,
        170,
        820,
      ),
      mkArc(
        "p-plan-r",
        planRgt.x,
        planRgt.y,
        feedbackR * 0.36,
        feedbackR * 0.68,
        170,
        820,
      ),
      mkArc(
        "p-sys-l",
        famL.x,
        famL.y,
        -feedbackR * 0.52,
        feedbackR * 0.44,
        300,
        900,
      ),
      mkArc(
        "p-sys-r",
        famRgt.x,
        famRgt.y,
        feedbackR * 0.52,
        feedbackR * 0.44,
        300,
        900,
      ),
      mkArc(
        "p-star-m",
        starMis.x,
        starMis.y + 12,
        -feedbackR * 0.25,
        feedbackR * 0.5,
        430,
        960,
      ),
      mkArc(
        "p-star-v",
        starVis.x,
        starVis.y + 12,
        feedbackR * 0.25,
        feedbackR * 0.5,
        430,
        960,
      ),
      mkArc("p-star-p", starPur.x, starPur.y + 18, feedbackR * 0.14, 24, 520, 1080),
      mkArc(
        "p-core-l",
        coreL.x,
        coreL.y,
        -feedbackR * 0.14,
        feedbackR * 0.42,
        600,
        1060,
      ),
      mkArc(
        "p-core-r",
        coreRgt.x,
        coreRgt.y,
        feedbackR * 0.14,
        feedbackR * 0.42,
        600,
        1060,
      ),
    ];
  }, [coreR, starR, familyR, planR, actionsR, feedbackR]);

  const nodeOpacity = (n: MapNode): number => {
    if (portalActive) {
      if (n.ring === "feedback") return 1;
      if (n.ring === "actions" || n.ring === "stars") return 0.94;
      return 0.82;
    }
    if (connectedKeys) return connectedKeys.has(n.key) ? 1 : 0.2;
    if (hoveredRing) return n.ring === hoveredRing ? 1 : 0.22;
    if (inspectedRing) return n.ring === inspectedRing ? 1 : 0.35;
    return 1;
  };

  // Smooth 60fps orbital rotation in Lively mode (Orbital layout only)
  // Keeps every node text label 100% upright and all connecting edges locked on target.
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    // Pre-cache all SVG element references once so the 60fps loop runs with zero DOM queries per frame!
    const nodeCache = graph.nodes
      .filter((n) => n.ring !== "meaning")
      .map((n) => {
        const esc = CSS.escape(n.key);
        const g = svg.querySelector<SVGGElement>(`[data-node-key="${esc}"]`);
        const titleEl = g?.querySelector<SVGTextElement>('[data-node-label="title"]') ?? null;
        const tspans = titleEl ? Array.from(titleEl.querySelectorAll("tspan")) : [];
        const lineHeight = titleEl ? Number(titleEl.getAttribute("data-line-height") || "12.5") : 12.5;
        const subEl = g?.querySelector<SVGTextElement>('[data-node-label="sub"]') ?? null;
        return { n, g, titleEl, tspans, lineHeight, subEl };
      });
    const ringKeys = Object.keys(ORBIT_SPEED_DEG_PER_SEC) as MapRingKey[];
    const ringEls = ringKeys.map((rk) => ({
      ringKey: rk,
      el: svg.querySelector<SVGCircleElement>(`[data-ring-spin="${rk}"]`),
    }));
    const subRingEls = graph.coreSubRings.map((sub, si) => ({
      sub,
      si,
      el: svg.querySelector<SVGCircleElement>(`[data-core-subring="${CSS.escape(sub.id)}"]`),
    }));
    const starPoly = svg.querySelector<SVGPolygonElement>("[data-star-triangle]");
    const portalIds = ["p-act-t", "p-act-o", "p-act-f", "p-star-m", "p-star-v", "p-star-p"];
    const portalEls = new Map(
      portalIds.map((id) => [
        id,
        {
          path: svg.querySelector<SVGPathElement>(`[data-portal-arc="${id}"]`),
          dot: svg.querySelector<SVGCircleElement>(`[data-portal-dot="${id}"]`),
        },
      ]),
    );
    let cachedActiveKey: string | null | undefined = undefined;
    let edgeEls: Array<{
      edge: MapEdge;
      el: SVGElement | null;
      endDot: SVGCircleElement | null;
    }> = [];

    const refreshEdgeCache = (activeKey: string | null) => {
      cachedActiveKey = activeKey;
      edgeEls = graph.edges.map((edge) => {
        const esc = CSS.escape(edge.id);
        return {
          edge,
          el: svg.querySelector<SVGElement>(`[data-edge-id="${esc}"]`),
          endDot:
            activeKey !== null && (edge.from === activeKey || edge.to === activeKey)
              ? svg.querySelector<SVGCircleElement>(`[data-edge-end-dot="${esc}"]`)
              : null,
        };
      });
    };

    const applyPositions = (elapsedSec: number) => {
      const livePos = new Map<string, { x: number; y: number }>();
      livePos.set("meaning", { x: 0, y: 0 });
      const liveSpeed = elapsedSec * orbitSpeedMult;

      for (let i = 0; i < nodeCache.length; i += 1) {
        const { n, g, titleEl, tspans, lineHeight, subEl } = nodeCache[i];
        const speed = n.coreSubRingSpeed ?? ORBIT_SPEED_DEG_PER_SEC[n.ring] ?? 0;
        const angle = n.angleDeg + speed * liveSpeed;
        const pt = polar(n.baseRadius, angle);
        livePos.set(n.key, pt);

        if (g) {
          g.setAttribute("transform", `translate(${pt.x.toFixed(1)}, ${pt.y.toFixed(1)})`);
          if (n.ring === "feedback") {
            const norm = ((angle % 360) + 360) % 360;
            g.style.visibility = Math.abs(norm - 90) < 14 ? "hidden" : "visible";
          }
          const scaledR = n.r * emblemScale;
          const placement = getLabelPlacement(angle, scaledR);
          let extraSubOffset = 0;
          if (titleEl) {
            titleEl.setAttribute("x", String(placement.dx));
            titleEl.setAttribute("y", String(placement.dy));
            titleEl.setAttribute("text-anchor", placement.textAnchor);
            if (tspans.length > 0) {
              for (let ti = 0; ti < tspans.length; ti += 1) {
                tspans[ti].setAttribute("x", String(placement.dx));
              }
              extraSubOffset = (tspans.length - 1) * lineHeight;
            }
          }
          if (subEl) {
            subEl.setAttribute("x", String(placement.dx));
            subEl.setAttribute("y", String(placement.subDy + extraSubOffset));
            subEl.setAttribute("text-anchor", placement.textAnchor);
          }
        }
      }

      for (let ri = 0; ri < ringEls.length; ri += 1) {
        const { ringKey, el } = ringEls[ri];
        if (el) {
          const dir = ringDriftOn && ri % 2 === 1 ? -1.35 : 1;
          const deg = (ORBIT_SPEED_DEG_PER_SEC[ringKey] ?? 0) * liveSpeed * dir;
          el.setAttribute("transform", `rotate(${deg.toFixed(2)})`);
        }
      }

      if (starPoly) {
        const pPt = livePos.get("star:purpose");
        const vPt = livePos.get("star:vision");
        const mPt = livePos.get("star:mission");
        if (pPt && vPt && mPt) {
          starPoly.setAttribute(
            "points",
            `${pPt.x.toFixed(1)},${pPt.y.toFixed(1)} ${vPt.x.toFixed(1)},${vPt.y.toFixed(1)} ${mPt.x.toFixed(1)},${mPt.y.toFixed(1)}`,
          );
        }
      }

      const curActiveKey = activeNodeKeyRef.current;
      if (curActiveKey !== cachedActiveKey) refreshEdgeCache(curActiveKey);

      for (let ei = 0; ei < edgeEls.length; ei += 1) {
        const { edge, el, endDot } = edgeEls[ei];
        if (!el) continue;
        const a = livePos.get(edge.from);
        const b = livePos.get(edge.to);
        if (!a || !b) continue;

        const isActiveEdge =
          curActiveKey !== null &&
          (edge.from === curActiveKey || edge.to === curActiveKey);

        if (isActiveEdge && el.tagName === "path") {
          const fromActive = edge.from === curActiveKey;
          const src = fromActive ? a : b;
          const dst = fromActive ? b : a;
          el.setAttribute(
            "d",
            describeCurvedPath(
              src.x,
              src.y,
              dst.x,
              dst.y,
              edge.kind === "anchor" ? 0 : edge.curvePull ?? 0.22,
            ),
          );
          if (endDot) {
            endDot.setAttribute("cx", dst.x.toFixed(1));
            endDot.setAttribute("cy", dst.y.toFixed(1));
          }
        } else if (el.tagName === "line") {
          el.setAttribute("x1", a.x.toFixed(1));
          el.setAttribute("y1", a.y.toFixed(1));
          el.setAttribute("x2", b.x.toFixed(1));
          el.setAttribute("y2", b.y.toFixed(1));
        } else {
          el.setAttribute(
            "d",
            describeCurvedPath(a.x, a.y, b.x, b.y, edge.curvePull ?? 0.25),
          );
        }
      }

      for (let si = 0; si < subRingEls.length; si += 1) {
        const { sub, el } = subRingEls[si];
        if (el) {
          const dir = ringDriftOn && si % 2 === 1 ? -1 : 1;
          const deg = sub.speedDegPerSec * liveSpeed * dir;
          el.setAttribute("transform", `rotate(${deg.toFixed(2)})`);
        }
      }

      const startY = feedbackR - 14;
      const starVis = livePos.get("star:vision");
      const starMis = livePos.get("star:mission");
      const starPur = livePos.get("star:purpose");
      const actTl = livePos.get("action:timeline");
      const actOut = livePos.get("action:achievements");
      const actFoc = livePos.get("action:focus");
      const dynamicArcs: Array<{ id: string; tx: number; ty: number; cx: number; cy: number }> = [];
      if (actTl) dynamicArcs.push({ id: "p-act-t", tx: actTl.x, ty: actTl.y + 18, cx: actTl.x * 0.4, cy: (startY + actTl.y) / 2 });
      if (actOut) dynamicArcs.push({ id: "p-act-o", tx: actOut.x + 4, ty: actOut.y + 12, cx: actOut.x * 0.65, cy: feedbackR * 0.52 });
      if (actFoc) dynamicArcs.push({ id: "p-act-f", tx: actFoc.x - 4, ty: actFoc.y + 12, cx: actFoc.x * 0.65, cy: feedbackR * 0.52 });
      if (starMis) dynamicArcs.push({ id: "p-star-m", tx: starMis.x, ty: starMis.y + 12, cx: starMis.x * 0.55, cy: feedbackR * 0.5 });
      if (starVis) dynamicArcs.push({ id: "p-star-v", tx: starVis.x, ty: starVis.y + 12, cx: starVis.x * 0.55, cy: feedbackR * 0.5 });
      if (starPur) dynamicArcs.push({ id: "p-star-p", tx: starPur.x, ty: starPur.y + 18, cx: starPur.x * 0.4 + feedbackR * 0.14, cy: 24 });
      for (let ai = 0; ai < dynamicArcs.length; ai += 1) {
        const arc = dynamicArcs[ai];
        const refs = portalEls.get(arc.id);
        if (refs?.path) {
          refs.path.setAttribute(
            "d",
            `M 0 ${startY.toFixed(1)} Q ${arc.cx.toFixed(1)} ${arc.cy.toFixed(1)} ${arc.tx.toFixed(1)} ${arc.ty.toFixed(1)}`,
          );
        }
        if (refs?.dot) {
          refs.dot.setAttribute("cx", arc.tx.toFixed(1));
          refs.dot.setAttribute("cy", arc.ty.toFixed(1));
        }
      }
    };

    if (motionMode !== "lively" || mapLayout !== "orbital" || prefersReduced) {
      orbitElapsedRef.current = 0;
      if (mapLayout === "orbital") applyPositions(0);
      return;
    }

    // Preserve orbital phase across zoom-driven graph rebuilds so rings/nodes never snap back to 0°!
    applyPositions(orbitElapsedRef.current);
    let rafId = 0;
    let lastTs = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.1, Math.max(0, (now - lastTs) / 1000));
      lastTs = now;
      orbitElapsedRef.current += dt;
      applyPositions(orbitElapsedRef.current);
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [motionMode, mapLayout, graph, emblemScale, feedbackR, orbitSpeedMult, ringDriftOn]);

  const handleNodeClick = (n: MapNode) => {
    if (suppressClickRef.current) return;
    if (inspectorOpen) {
      setInspectTarget(n.inspectTarget);
      return;
    }
    n.onDirectClick();
  };

  const handleRingClick = (ring: MapRingKey) => {
    if (suppressClickRef.current) return;
    if (inspectorOpen) {
      setInspectTarget({ kind: "ring", ring });
    }
  };

  const activeDotColor = activeNode
    ? activeNode.ring === "actions" || activeNode.ring === "feedback"
      ? "var(--map-evergreen)"
      : activeNode.ring === "core"
        ? getCoreCategoryStyle(activeNode.coreTier).stroke
        : activeNode.ring === "systems"
          ? "var(--map-text-secondary)"
          : "var(--map-accent)"
    : "var(--map-accent)";

  const renderNodeGlyph = (n: MapNode, isActive: boolean) => {
    if (n.ring === "stars") {
      return (
        <>
          <circle
            cx={0}
            cy={0}
            r={n.r}
            fill="var(--map-surface)"
            stroke={isActive ? "var(--map-accent)" : "var(--map-border-strong)"}
            strokeWidth={isActive ? 2.1 : 1.5}
          />
          <path
            d="M 0 -10 L 2.8 -2.8 L 10 0 L 2.8 2.8 L 0 10 L -2.8 2.8 L -10 0 L -2.8 -2.8 Z"
            fill="var(--map-accent)"
          />
        </>
      );
    }

    if (n.ring === "systems") {
      const stroke = isActive ? "var(--map-accent)" : "var(--map-border-strong)";
      const ink = isActive ? "var(--map-accent)" : "var(--map-text-primary)";
      return (
        <>
          <polygon
            points={HEX_POINTS}
            fill="var(--map-surface)"
            stroke={stroke}
            strokeWidth={isActive ? 2 : 1.4}
            strokeLinejoin="round"
          />
          <g stroke={ink} strokeWidth={1.15} strokeLinecap="round" fill="none">
            <line x1={0} y1={-3.5} x2={-4} y2={3.5} />
            <line x1={0} y1={-3.5} x2={4} y2={3.5} />
          </g>
          <circle cx={0} cy={-4} r={1.8} fill={ink} />
          <circle cx={-4.2} cy={3.8} r={1.7} fill={ink} />
          <circle cx={4.2} cy={3.8} r={1.7} fill={ink} />
        </>
      );
    }

    if (n.ring === "plans") {
      const stroke = "var(--map-accent)";
      const fill = isActive ? "var(--map-accent)" : "var(--map-surface)";
      const ink = isActive ? "var(--map-accent-fg)" : "var(--map-accent)";
      if (n.planRole === "goal") {
        return (
          <>
            <polygon
              points={DIAMOND_POINTS}
              fill={fill}
              stroke={stroke}
              strokeWidth={1.5}
              strokeLinejoin="round"
            />
            <circle cx={0} cy={0} r={4.2} fill="none" stroke={ink} strokeWidth={1.2} />
            <circle cx={0} cy={0} r={1.6} fill={ink} />
          </>
        );
      }
      if (n.planRole === "objective") {
        return (
          <>
            <polygon
              points={OCT_POINTS}
              fill={fill}
              stroke={stroke}
              strokeWidth={1.5}
              strokeLinejoin="round"
            />
            <line
              x1={-3}
              y1={4.6}
              x2={-3}
              y2={-4.6}
              stroke={ink}
              strokeWidth={1.3}
              strokeLinecap="round"
            />
            <polygon points="-2.4,-4.4 4.4,-2 -2.4,0.6" fill={ink} />
          </>
        );
      }
      return (
        <>
          <rect
            x={-9.5}
            y={-9.5}
            width={19}
            height={19}
            rx={4.5}
            fill={fill}
            stroke={stroke}
            strokeWidth={1.5}
          />
          <g stroke={ink} strokeWidth={1.25} strokeLinecap="round">
            <line x1={-4.2} y1={-3.5} x2={4.5} y2={-3.5} />
            <line x1={-4.2} y1={0} x2={4.5} y2={0} />
            <line x1={-4.2} y1={3.5} x2={1.8} y2={3.5} />
          </g>
        </>
      );
    }

    if (n.ring === "actions") {
      const stroke = "var(--map-evergreen)";
      const fill = isActive ? "var(--map-evergreen)" : "var(--map-surface)";
      const ink = isActive ? "var(--map-bg)" : "var(--map-evergreen)";
      return (
        <>
          <circle
            cx={0}
            cy={0}
            r={n.r + 3.5}
            fill="none"
            stroke={stroke}
            strokeWidth={0.95}
            strokeDasharray="2.5 2.5"
            opacity={isActive ? 0.9 : 0.45}
          />
          <circle
            cx={0}
            cy={0}
            r={n.r}
            fill={fill}
            stroke={stroke}
            strokeWidth={isActive ? 2 : 1.5}
          />
          {n.actionId === "focus" && (
            <g stroke={ink} strokeWidth={1.3} strokeLinecap="round" fill="none">
              <circle cx={0} cy={0} r={4.6} />
              <line x1={0} y1={-7.2} x2={0} y2={-4.6} />
              <line x1={0} y1={4.6} x2={0} y2={7.2} />
              <line x1={-7.2} y1={0} x2={-4.6} y2={0} />
              <line x1={4.6} y1={0} x2={7.2} y2={0} />
              <circle cx={0} cy={0} r={1.4} fill={ink} stroke="none" />
            </g>
          )}
          {n.actionId === "timeline" && (
            <g stroke={ink} strokeWidth={1.35} strokeLinecap="round" fill="none">
              <circle cx={0} cy={0} r={6} />
              <line x1={0} y1={0} x2={0} y2={-3.6} />
              <line x1={0} y1={0} x2={3} y2={1.8} />
            </g>
          )}
          {n.actionId === "achievements" && (
            <g
              stroke={ink}
              strokeWidth={1.25}
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            >
              <path d="M -4.2 -5 L 4.2 -5 L 3.4 0.5 C 3.1 2.7 1.7 3.8 0 3.8 C -1.7 3.8 -3.1 2.7 -3.4 0.5 Z" />
              <line x1={0} y1={3.8} x2={0} y2={6.2} />
              <line x1={-3} y1={6.2} x2={3} y2={6.2} />
            </g>
          )}
        </>
      );
    }

    if (n.ring === "feedback") {
      return (
        <path
          d={`M 0 ${-n.r} L ${n.r} 0 L 0 ${n.r} L ${-n.r} 0 Z`}
          fill={n.resolved ? "var(--map-surface)" : "var(--map-evergreen)"}
          stroke={n.resolved ? "var(--map-border-strong)" : "var(--map-bg)"}
          strokeWidth={1.4}
        />
      );
    }

    if (n.ring === "core") {
      const style = getCoreCategoryStyle(n.coreTier);
      const stroke = isActive ? "var(--map-accent)" : style.stroke;
      const fill = isActive ? "var(--map-accent)" : style.fillSoft;
      const ink = isActive ? "var(--map-accent-fg)" : style.stroke;
      const r = n.r;

      if (style.shape === "star4") {
        // Tier 0: Values — radiant 4-point compass star (largest)
        const inner = r * 0.34;
        return (
          <>
            <circle
              cx={0}
              cy={0}
              r={r * 1.1}
              fill={style.fillSoft}
              opacity={isActive ? 0.9 : 0.45}
            />
            <path
              d={`M 0 ${-r * 1.25} L ${inner} ${-inner} L ${r * 1.25} 0 L ${inner} ${inner} L 0 ${r * 1.25} L ${-inner} ${inner} L ${-r * 1.25} 0 L ${-inner} ${-inner} Z`}
              fill={fill}
              stroke={stroke}
              strokeWidth={isActive ? 1.8 : 1.4}
              strokeLinejoin="round"
            />
            <circle cx={0} cy={0} r={r * 0.24} fill={isActive ? "var(--map-accent-fg)" : "var(--map-bg)"} />
          </>
        );
      }

      if (style.shape === "double-orb") {
        // Tier 1: Beliefs — concentric double conviction orb
        return (
          <>
            <circle
              cx={0}
              cy={0}
              r={r}
              fill={fill}
              stroke={stroke}
              strokeWidth={isActive ? 1.9 : 1.45}
            />
            <circle cx={0} cy={0} r={r * 0.44} fill={ink} />
          </>
        );
      }

      if (style.shape === "prism-diamond") {
        // Tier 2: Paradigms — prism diamond mental-lens frame
        const d = r * 1.15;
        return (
          <>
            <polygon
              points={`0,${-d} ${d},0 0,${d} ${-d},0`}
              fill={fill}
              stroke={stroke}
              strokeWidth={isActive ? 1.8 : 1.35}
              strokeLinejoin="round"
            />
            <line
              x1={-d * 0.42}
              y1={0}
              x2={d * 0.42}
              y2={0}
              stroke={ink}
              strokeWidth={1.1}
              strokeLinecap="round"
              opacity={0.85}
            />
            <circle cx={0} cy={0} r={1.3} fill={ink} />
          </>
        );
      }

      // Tier 3: Principles — crisp small cut hexagon (smallest)
      const hexPts = regularPolygonPoints(6, r * 1.1, 30);
      return (
        <>
          <polygon
            points={hexPts}
            fill={fill}
            stroke={stroke}
            strokeWidth={isActive ? 1.7 : 1.3}
            strokeLinejoin="round"
          />
          <circle cx={0} cy={0} r={1.45} fill={ink} />
        </>
      );
    }

    const color = nodeAccentColor(n.color);
    return (
      <circle
        cx={0}
        cy={0}
        r={n.r}
        fill={isActive ? "var(--map-accent)" : color}
        stroke="var(--map-bg)"
        strokeWidth={2}
      />
    );
  };

  const renderCoreMiniGlyph = (tier: number, stroke: string) => {
    const style = getCoreCategoryStyle(tier);
    if (style.shape === "star4") {
      return (
        <path
          d="M 0 -5 L 1.6 -1.6 L 5 0 L 1.6 1.6 L 0 5 L -1.6 1.6 L -5 0 L -1.6 -1.6 Z"
          fill={stroke}
        />
      );
    }
    if (style.shape === "double-orb") {
      return (
        <>
          <circle cx={0} cy={0} r={3.9} fill="none" stroke={stroke} strokeWidth={1.2} />
          <circle cx={0} cy={0} r={1.6} fill={stroke} />
        </>
      );
    }
    if (style.shape === "prism-diamond") {
      return (
        <polygon
          points="0,-4.4 4.4,0 0,4.4 -4.4,0"
          fill="none"
          stroke={stroke}
          strokeWidth={1.25}
          strokeLinejoin="round"
        />
      );
    }
    return (
      <polygon
        points={regularPolygonPoints(6, 3.7, 30)}
        fill="none"
        stroke={stroke}
        strokeWidth={1.2}
        strokeLinejoin="round"
      />
    );
  };

  const sunPulseClass =
    motionMode === "calm"
      ? "compass-sun-pulse-calm"
      : motionMode === "lively"
        ? "compass-sun-pulse-lively"
        : "";

  return (
    <div className="relative flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
      {/* Left Pane: Constellation Map Canvas (100% full height on mobile, 60% side-by-side on desktop when Inspector is open) */}
      <div
        className={`relative min-h-0 overflow-hidden select-none overscroll-none transition-[width] duration-200 ${
          inspectorOpen
            ? "flex-1 w-full lg:h-full lg:w-[60%] lg:shrink-0"
            : "flex-1 w-full"
        }`}
        style={
          {
            backgroundColor: "var(--map-bg)",
            "--compass-speed-mult": String(speedCssMult),
            WebkitUserSelect: "none",
            WebkitTouchCallout: "none",
            ...activeBgOption.vars,
          } as React.CSSProperties
        }
      >
        <CompassMapBackgroundLayer bgId={bgId} />

        {/* Interactive Pan/Zoom Canvas */}
        <div
          ref={containerRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onLostPointerCapture={handlePointerUp}
          onClick={(e) => {
            if (suppressClickRef.current) return;
            if (
              inspectorOpen &&
              (e.target === e.currentTarget ||
                (e.target as HTMLElement).tagName === "svg")
            ) {
              setInspectTarget(null);
            }
          }}
          onDoubleClick={(e) => {
            if (
              e.target === e.currentTarget ||
              (e.target as HTMLElement).tagName === "svg"
            ) {
              fitToViewport();
            }
          }}
          className={`w-full h-full relative overflow-hidden touch-none overscroll-none ${isDragging ? "cursor-grabbing" : "cursor-grab"}`}
          style={{ touchAction: "none" }}
        >
            {mapLayout === "constellation" ? (
              <svg
                ref={svgRef}
                width="100%"
                height="100%"
                viewBox={dynamicViewBox}
                preserveAspectRatio="xMidYMid meet"
                className="block w-full h-full pointer-events-auto touch-none"
                style={{ shapeRendering: "geometricPrecision", textRendering: "geometricPrecision", touchAction: "none" }}
              >
                <defs>
                  <radialGradient id="compass-portal-core-cs" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="#04070d" stopOpacity="1" />
                    <stop offset="68%" stopColor="#09181b" stopOpacity="0.96" />
                    <stop offset="100%" stopColor="#17524c" stopOpacity="0.7" />
                  </radialGradient>
                </defs>

                {/* Ambient Twinkling Starfield */}
                {twinkleStars && (
                  <g pointerEvents="none">
                    {ambientStars.map((st) => (
                      <g
                        key={st.id}
                        transform={`translate(${st.x}, ${st.y})`}
                        className={isAnimated ? "compass-star-twinkle" : undefined}
                        style={
                          isAnimated
                            ? ({
                                "--twinkle-dur": `${st.dur}s`,
                                animationDelay: `${st.delay}s`,
                              } as React.CSSProperties)
                            : { opacity: st.accent ? 0.42 : 0.24 }
                        }
                      >
                        {st.cross ? (
                          <path
                            d={`M 0 ${(-st.r * 2.1).toFixed(1)} L ${(st.r * 0.45).toFixed(1)} ${(-st.r * 0.45).toFixed(1)} L ${(st.r * 2.1).toFixed(1)} 0 L ${(st.r * 0.45).toFixed(1)} ${(st.r * 0.45).toFixed(1)} L 0 ${(st.r * 2.1).toFixed(1)} L ${(-st.r * 0.45).toFixed(1)} ${(st.r * 0.45).toFixed(1)} L ${(-st.r * 2.1).toFixed(1)} 0 L ${(-st.r * 0.45).toFixed(1)} ${(-st.r * 0.45).toFixed(1)} Z`}
                            fill={st.accent ? "var(--map-accent)" : "var(--map-text-muted)"}
                          />
                        ) : (
                          <circle
                            cx={0}
                            cy={0}
                            r={st.r}
                            fill={st.accent ? "var(--map-accent)" : "var(--map-text-muted)"}
                          />
                        )}
                      </g>
                    ))}
                  </g>
                )}

                {/* Subtle Vertical Meridian Spine */}
                <line
                  x1={0}
                  y1={strataLayout.meaningY}
                  x2={0}
                  y2={strataLayout.portalPos.y}
                  stroke="var(--map-spine)"
                  strokeWidth={1}
                  strokeDasharray="3 7"
                  className={ringDriftOn ? "compass-dash-drift" : undefined}
                  opacity={0.3}
                  pointerEvents="none"
                />

                {/* Top-Down Horizontal Strata Rails & Labels */}
                <g>
                  {strataLayout.strata.map((s, sIdx) => {
                    const isFeedbackTarget = portalActive && s.key !== "feedback";
                    const lit = effectiveRing === s.key;
                    const strokeColor = isFeedbackTarget
                      ? "var(--map-evergreen)"
                      : s.colorVar;
                    const railStartX = -strataLayout.halfSpan;
                    const railEndX = strataLayout.halfSpan;

                    if (s.key === "core" && strataLayout.coreSubRows.length > 0) {
                      const bandTop = s.bandTop ?? s.y - 40;
                      const bandBottom = s.bandBottom ?? s.y + 40;
                      const bandHeight = bandBottom - bandTop;
                      return (
                        <g key={s.key} style={{ transition: "opacity 280ms ease" }}>
                          {inspectorOpen && (
                            <rect
                              x={railStartX - 165}
                              y={bandTop}
                              width={strataLayout.halfSpan * 2 + 180}
                              height={bandHeight}
                              rx={10}
                              fill="transparent"
                              className="cursor-pointer"
                              onMouseEnter={() => setHoveredRing("core")}
                              onMouseLeave={() => setHoveredRing(null)}
                              onClick={() => handleRingClick("core")}
                            />
                          )}
                          {/* Subtle tinted bracket band framing the 4 stacked Core sub-rows */}
                          <rect
                            x={railStartX - 4}
                            y={bandTop}
                            width={strataLayout.halfSpan * 2 + 8}
                            height={bandHeight}
                            rx={12}
                            fill={lit ? "var(--map-accent-soft)" : "var(--map-surface)"}
                            stroke={
                              lit || isFeedbackTarget
                                ? strokeColor
                                : "var(--map-border)"
                            }
                            strokeWidth={lit ? 1.3 : 0.75}
                            strokeDasharray={lit ? undefined : "4 6"}
                            opacity={
                              portalActive
                                ? 0.42
                                : effectiveRing && !lit
                                  ? 0.14
                                  : lit
                                    ? 0.55
                                    : 0.24
                            }
                            pointerEvents="none"
                          />
                          {/* Left-side Core group heading bracket */}
                          <text
                            x={railStartX - 122}
                            y={s.y + 3.5}
                            textAnchor="end"
                            fontSize={10}
                            fontWeight={lit ? 700 : 650}
                            letterSpacing="0.09em"
                            fill={lit || isFeedbackTarget ? strokeColor : "var(--map-text-muted)"}
                            opacity={
                              portalActive
                                ? 0.92
                                : effectiveRing && !lit
                                  ? 0.28
                                  : 0.78
                            }
                            style={{ textTransform: "uppercase" }}
                            pointerEvents="none"
                          >
                            Core of Code
                          </text>
                          <line
                            x1={railStartX - 110}
                            y1={bandTop + 18}
                            x2={railStartX - 110}
                            y2={bandBottom - 18}
                            stroke={lit || isFeedbackTarget ? strokeColor : "var(--map-border-strong)"}
                            strokeWidth={1}
                            opacity={effectiveRing && !lit && !portalActive ? 0.22 : 0.55}
                            pointerEvents="none"
                          />
                          {/* 4 stacked Core category sub-rows (Values top -> Principles bottom) */}
                          {strataLayout.coreSubRows.map((row) => {
                            const rowStyle = getCoreCategoryStyle(row.tier);
                            const rowColor = isFeedbackTarget
                              ? "var(--map-evergreen)"
                              : row.stroke;
                            const isRowActive =
                              activeNode?.ring === "core" &&
                              activeNode.coreCategoryId === row.id;
                            return (
                              <g key={row.id}>
                                {(lit || isRowActive) && (
                                  <line
                                    x1={railStartX + 8}
                                    y1={row.y}
                                    x2={railEndX - 8}
                                    y2={row.y}
                                    stroke={rowColor}
                                    strokeWidth={isRowActive ? 4.5 : 2.5}
                                    opacity={isRowActive ? 0.16 : 0.08}
                                    pointerEvents="none"
                                  />
                                )}
                                <line
                                  x1={railStartX + 8}
                                  y1={row.y}
                                  x2={railEndX - 8}
                                  y2={row.y}
                                  stroke={rowColor}
                                  strokeWidth={isRowActive ? 1.4 : 0.85}
                                  strokeDasharray={isRowActive ? undefined : rowStyle.orbitDash}
                                  className={
                                    [
                                      !isRowActive && ringDriftOn
                                        ? row.tier % 2 === 0
                                          ? "compass-dash-drift"
                                          : "compass-dash-drift-rev"
                                        : "",
                                      ringPulseOn && !isMobile ? "compass-ring-pulse-wave" : "",
                                    ]
                                      .filter(Boolean)
                                      .join(" ") || undefined
                                  }
                                  style={
                                    ringPulseOn
                                      ? { animationDelay: `${(0.4 + row.tier * 0.35).toFixed(2)}s` }
                                      : undefined
                                  }
                                  opacity={
                                    portalActive
                                      ? 0.52
                                      : effectiveRing && !lit
                                        ? 0.22
                                        : isRowActive
                                          ? 0.92
                                          : 0.52
                                  }
                                  pointerEvents="none"
                                />
                                <g
                                  transform={`translate(${railStartX - 14}, ${row.y})`}
                                  opacity={effectiveRing && !lit && !portalActive ? 0.3 : 0.92}
                                  pointerEvents="none"
                                >
                                  {renderCoreMiniGlyph(row.tier, rowColor)}
                                </g>
                                <text
                                  x={railStartX - 24}
                                  y={row.y + 3.2}
                                  textAnchor="end"
                                  fontSize={9.4}
                                  fontWeight={isRowActive || lit ? 700 : 600}
                                  letterSpacing="0.08em"
                                  fill={rowColor}
                                  opacity={
                                    portalActive
                                      ? 0.88
                                      : effectiveRing && !lit
                                        ? 0.28
                                        : isRowActive
                                          ? 0.98
                                          : 0.82
                                  }
                                  style={{ textTransform: "uppercase" }}
                                  pointerEvents="none"
                                >
                                  {row.name}
                                </text>
                              </g>
                            );
                          })}
                        </g>
                      );
                    }

                    return (
                      <g key={s.key} style={{ transition: "opacity 280ms ease" }}>
                        {inspectorOpen && (
                          <rect
                            x={railStartX - 150}
                            y={s.y - 24}
                            width={strataLayout.halfSpan * 2 + 160}
                            height={48}
                            fill="transparent"
                            className="cursor-pointer"
                            onMouseEnter={() => setHoveredRing(s.key)}
                            onMouseLeave={() => setHoveredRing(null)}
                            onClick={() => handleRingClick(s.key)}
                          />
                        )}
                        {(lit || isFeedbackTarget) && (
                          <line
                            x1={railStartX}
                            y1={s.y}
                            x2={railEndX}
                            y2={s.y}
                            stroke={strokeColor}
                            strokeWidth={lit ? 5 : 3}
                            opacity={lit ? 0.14 : 0.08}
                            pointerEvents="none"
                          />
                        )}
                        <line
                          x1={railStartX}
                          y1={s.y}
                          x2={railEndX}
                          y2={s.y}
                          stroke={lit || isFeedbackTarget ? strokeColor : "var(--map-border)"}
                          strokeWidth={lit ? 1.5 : 0.9}
                          strokeDasharray={lit ? undefined : "4 6"}
                          className={
                            [
                              !lit && ringDriftOn
                                ? sIdx % 2 === 0
                                  ? "compass-dash-drift"
                                  : "compass-dash-drift-rev"
                                : "",
                              ringPulseOn && !isMobile ? "compass-ring-pulse-wave" : "",
                            ]
                              .filter(Boolean)
                              .join(" ") || undefined
                          }
                          style={
                            ringPulseOn
                              ? { animationDelay: `${(sIdx * 0.45).toFixed(2)}s` }
                              : undefined
                          }
                          opacity={
                            portalActive
                              ? lit
                                ? 0.92
                                : 0.56
                              : effectiveRing && !lit
                                ? 0.28
                                : 0.72
                          }
                          pointerEvents="none"
                        />
                        <circle
                          cx={railStartX - 10}
                          cy={s.y}
                          r={lit ? 3.2 : 2.2}
                          fill={lit || isFeedbackTarget ? strokeColor : "var(--map-text-muted)"}
                          opacity={effectiveRing && !lit && !portalActive ? 0.35 : 0.9}
                          pointerEvents="none"
                        />
                        <text
                          x={railStartX - 20}
                          y={s.y + 3.5}
                          textAnchor="end"
                          fontSize={10.5}
                          fontWeight={lit ? 700 : 600}
                          letterSpacing="0.08em"
                          fill={lit || isFeedbackTarget ? strokeColor : "var(--map-text-muted)"}
                          opacity={
                            portalActive
                              ? 0.92
                              : effectiveRing && !lit
                                ? 0.32
                                : 0.82
                          }
                          style={{ textTransform: "uppercase" }}
                          pointerEvents="none"
                        >
                          {s.label}
                        </text>
                      </g>
                    );
                  })}
                </g>

                {/* Vertical-Flowing Constellation Threads (spiral out with traveling spark dot on hover/selection) */}
                <g pointerEvents="none">
                  {graph.edges.map((edge, ei) => {
                    const p1 = strataLayout.posByKey.get(edge.from);
                    const p2 = strataLayout.posByKey.get(edge.to);
                    if (!p1 || !p2) return null;
                    const isHighlighted =
                      activeNodeKey !== null &&
                      (edge.from === activeNodeKey || edge.to === activeNodeKey);
                    const stroke =
                      edge.kind === "feedback"
                        ? "var(--map-evergreen)"
                        : isHighlighted
                          ? "var(--map-accent)"
                          : "var(--map-spine)";

                    if (isHighlighted && activeNodeKey) {
                      const fromActive = edge.from === activeNodeKey;
                      const src = fromActive ? p1 : p2;
                      const dst = fromActive ? p2 : p1;
                      const d = describeVerticalStrataPath(src.x, src.y, dst.x, dst.y);
                      const staggerSec = Math.min(0.28, (ei % 8) * 0.035);
                      return (
                        <g key={`${edge.id}-${activeNodeKey}`}>
                          <path
                            d={d}
                            fill="none"
                            stroke={stroke}
                            strokeWidth={1.7}
                            strokeLinecap="round"
                            pathLength={1}
                            className={isAnimated ? "compass-edge-spiral-draw" : undefined}
                            style={
                              isAnimated
                                ? { animationDelay: `${staggerSec.toFixed(3)}s` }
                                : { opacity: 0.84 }
                            }
                          />
                          <circle
                            cx={dst.x}
                            cy={dst.y}
                            r={3.2}
                            fill={stroke}
                            stroke="var(--map-halo)"
                            strokeWidth={1.2}
                            opacity={0.96}
                          />
                        </g>
                      );
                    }

                    return (
                      <path
                        key={edge.id}
                        d={describeVerticalStrataPath(p1.x, p1.y, p2.x, p2.y)}
                        fill="none"
                        stroke={stroke}
                        strokeWidth={edge.kind === "anchor" ? 0.85 : 1.05}
                        strokeDasharray={edge.kind === "feedback" ? "4 4" : undefined}
                        opacity={
                          activeNodeKey
                            ? 0.04
                            : edge.kind === "feedback"
                              ? 0.28
                              : edge.kind === "anchor"
                                ? 0.14
                                : 0.24
                        }
                      />
                    );
                  })}
                </g>

                {/* Top Anchor: Meaning Sun */}
                {(() => {
                  const pos = strataLayout.posByKey.get("meaning") ?? {
                    x: 0,
                    y: strataLayout.meaningY,
                  };
                  return (
                    <g
                      role="button"
                      tabIndex={0}
                      aria-label="Meaning Of Life"
                      transform={`translate(${pos.x}, ${pos.y})`}
                      className="cursor-pointer outline-none"
                      opacity={nodeOpacity(meaningNode)}
                      onPointerEnter={(e) => { if (e.pointerType === "mouse") setHoveredKey("meaning"); }}
                      onPointerLeave={(e) => { if (e.pointerType === "mouse") setHoveredKey(null); }}
                      onClick={() => handleNodeClick(meaningNode)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          handleNodeClick(meaningNode);
                        }
                      }}
                    >
                      {(motionMode === "lively" || activeNodeKey === "meaning") && (
                        <circle
                          cx={0}
                          cy={0}
                          r={68}
                          fill="none"
                          stroke="var(--map-accent)"
                          strokeWidth={activeNodeKey === "meaning" ? 1.5 : 1.2}
                          className={
                            isAnimated
                              ? activeNodeKey === "meaning"
                                ? "compass-node-ripple"
                                : "compass-sun-ripple-lively"
                              : undefined
                          }
                          pointerEvents="none"
                        />
                      )}
                      {isAnimated && activeNodeKey === "meaning" && (
                        <circle
                          cx={0}
                          cy={0}
                          r={68}
                          fill="none"
                          stroke="var(--map-accent)"
                          strokeWidth={1.15}
                          className="compass-node-ripple-delayed"
                          pointerEvents="none"
                        />
                      )}
                      <circle
                        cx={0}
                        cy={0}
                        r={66}
                        fill="var(--map-accent-soft)"
                        stroke="var(--map-accent)"
                        strokeWidth={
                          effectiveRing === "meaning" || meaningNode.selected ? 1.8 : 0.95
                        }
                        opacity={
                          effectiveRing === "meaning" || meaningNode.selected ? 0.96 : 0.62
                        }
                        className={sunPulseClass}
                      />
                      <circle
                        cx={0}
                        cy={0}
                        r={54}
                        fill="var(--map-surface)"
                        stroke={
                          effectiveRing === "meaning" || meaningNode.selected
                            ? "var(--map-accent)"
                            : "var(--map-border-strong)"
                        }
                        strokeWidth={
                          effectiveRing === "meaning" || meaningNode.selected ? 2.2 : 1.4
                        }
                      />
                      <path
                        d="M 0 -42 L 4.5 -4.5 L 42 0 L 4.5 4.5 L 0 42 L -4.5 4.5 L -42 0 L -4.5 -4.5 Z"
                        fill="var(--map-accent)"
                        opacity={0.16}
                      />
                      <text
                        x={0}
                        y={-3}
                        textAnchor="middle"
                        fontSize={13}
                        fontWeight={700}
                        fill="var(--map-text-primary)"
                      >
                        Meaning
                      </text>
                      <text
                        x={0}
                        y={13}
                        textAnchor="middle"
                        fontSize={10}
                        fontWeight={500}
                        fill="var(--map-accent)"
                      >
                        → Happiness
                      </text>
                    </g>
                  );
                })()}

                {/* All Strata Star Nodes */}
                {graph.nodes
                  .filter((n) => n.ring !== "meaning")
                  .map((n) => {
                    const pos = strataLayout.posByKey.get(n.key);
                    if (!pos) return null;
                    const isActive = hoveredKey === n.key || Boolean(n.selected);
                    const isRelated =
                      connectedKeys !== null && connectedKeys.has(n.key);
                    const dimOpacity = nodeOpacity(n);
                    const scaledR = n.r * emblemScale;
                    const isNorthStar = n.ring === "stars";
                    const isAction = n.ring === "actions";
                    const isFeedback = n.ring === "feedback";
                    const labelY = scaledR + 15 + pos.staggerBelow;

                    return (
                      <g
                        key={n.key}
                        role="button"
                        tabIndex={0}
                        aria-label={n.title}
                        transform={`translate(${pos.x.toFixed(1)}, ${pos.y.toFixed(1)})`}
                        opacity={dimOpacity}
                        className="cursor-pointer outline-none"
                        style={{ transition: "opacity 140ms ease" }}
                        onPointerEnter={(e) => { if (e.pointerType === "mouse") setHoveredKey(n.key); }}
                        onPointerLeave={(e) => { if (e.pointerType === "mouse") setHoveredKey(null); }}
                        onClick={() => handleNodeClick(n)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            handleNodeClick(n);
                          }
                        }}
                      >
                        <circle
                          cx={0}
                          cy={0}
                          r={Math.max(isMobile ? 30 : 20, scaledR + (isMobile ? 16 : 8))}
                          fill="transparent"
                        />
                        <g transform={`scale(${emblemScale})`}>
                          {isActive && isAnimated && (
                            <>
                              <circle
                                cx={0}
                                cy={0}
                                r={n.r + 7}
                                fill="none"
                                stroke={
                                  n.ring === "core"
                                    ? getCoreCategoryStyle(n.coreTier).stroke
                                    : isFeedback || isAction
                                      ? "var(--map-evergreen)"
                                      : "var(--map-accent)"
                                }
                                strokeWidth={1.35}
                                className="compass-node-ripple"
                                pointerEvents="none"
                              />
                              <circle
                                cx={0}
                                cy={0}
                                r={n.r + 7}
                                fill="none"
                                stroke={
                                  n.ring === "core"
                                    ? getCoreCategoryStyle(n.coreTier).stroke
                                    : isFeedback || isAction
                                      ? "var(--map-evergreen)"
                                      : "var(--map-accent)"
                                }
                                strokeWidth={1.0}
                                className="compass-node-ripple-delayed"
                                pointerEvents="none"
                              />
                            </>
                          )}
                          {(isActive || (isRelated && connectedKeys !== null)) && (
                            <circle
                              cx={0}
                              cy={0}
                              r={n.r + 7}
                              fill={
                                n.ring === "core"
                                  ? getCoreCategoryStyle(n.coreTier).fillSoft
                                  : isFeedback || isAction
                                    ? "var(--map-evergreen-soft)"
                                    : "var(--map-accent-soft)"
                              }
                              stroke={
                                n.ring === "core"
                                  ? getCoreCategoryStyle(n.coreTier).stroke
                                  : isFeedback || isAction
                                    ? "var(--map-evergreen)"
                                    : "var(--map-accent)"
                              }
                              strokeWidth={1.1}
                              opacity={isActive ? 0.96 : 0.65}
                            />
                          )}
                          {renderNodeGlyph(n, isActive)}
                        </g>
                        {(() => {
                          const titleFontSize =
                            (isNorthStar ? 12 : isAction ? 11 : 10.5) +
                            (inspectorOpen ? 0.5 : 0);
                          const titleLineHeight = Number((titleFontSize * 1.18).toFixed(1));
                          const titleLines =
                            labelOverflowMode === "wrap"
                              ? wrapTextLines(
                                  n.title,
                                  isFull ? 26 : 19,
                                  isFull ? 3 : 2,
                                )
                              : [
                                  isFull
                                    ? truncateText(n.title, 38)
                                    : n.shortTitle,
                                ];
                          const subY = labelY + 13 + (titleLines.length - 1) * titleLineHeight;
                          return (
                            <>
                              <text
                                x={0}
                                y={labelY}
                                textAnchor="middle"
                                fontSize={titleFontSize}
                                fontWeight={isNorthStar || isAction || isActive ? 650 : 500}
                                fill={
                                  isActive
                                    ? n.ring === "core"
                                      ? getCoreCategoryStyle(n.coreTier).stroke
                                      : isAction || isFeedback
                                        ? "var(--map-evergreen)"
                                        : "var(--map-accent)"
                                    : isNorthStar || n.ring === "core" || n.ring === "systems"
                                      ? "var(--map-text-primary)"
                                      : "var(--map-text-secondary)"
                                }
                                stroke="var(--map-halo)"
                                strokeWidth={3.5}
                                paintOrder="stroke"
                                pointerEvents="none"
                              >
                                {titleLines.length > 1
                                  ? titleLines.map((line, li) => (
                                      <tspan
                                        key={li}
                                        x={0}
                                        dy={li === 0 ? 0 : titleLineHeight}
                                      >
                                        {line}
                                      </tspan>
                                    ))
                                  : titleLines[0]}
                              </text>
                              {isFull && (
                                <text
                                  x={0}
                                  y={subY}
                                  textAnchor="middle"
                                  fontSize={9.2}
                                  fill="var(--map-text-muted)"
                                  stroke="var(--map-halo)"
                                  strokeWidth={2.5}
                                  paintOrder="stroke"
                                  pointerEvents="none"
                                >
                                  {truncateText(n.subtitle, 34)}
                                </text>
                              )}
                            </>
                          );
                        })()}
                      </g>
                    );
                  })}

                {/* Upward Return Arcs from Bottom Feedback Portal */}
                <g pointerEvents="none">
                  {strataLayout.returnArcs.map((arc) => (
                    <g key={arc.id}>
                      <path
                        d={arc.d}
                        pathLength={100}
                        fill="none"
                        stroke="var(--map-evergreen)"
                        strokeWidth={1.7}
                        strokeLinecap="round"
                        strokeDasharray="100"
                        strokeDashoffset={portalActive ? 0 : 100}
                        opacity={portalActive ? 0.82 : 0}
                        style={{
                          transitionProperty: "stroke-dashoffset, opacity",
                          transitionDuration: portalActive
                            ? `${arc.durationMs}ms, 260ms`
                            : "260ms, 220ms",
                          transitionTimingFunction:
                            "cubic-bezier(0.22, 1, 0.36, 1), ease",
                          transitionDelay: portalActive
                            ? `${arc.delayMs}ms, ${arc.delayMs}ms`
                            : "0ms, 0ms",
                        }}
                      />
                      <circle
                        cx={arc.tx}
                        cy={arc.ty}
                        r={3.2}
                        fill="var(--map-evergreen)"
                        stroke="var(--map-halo)"
                        strokeWidth={1.2}
                        opacity={portalActive ? 0.96 : 0}
                        style={{
                          transition: portalActive
                            ? `opacity 240ms ease ${arc.delayMs + Math.round(arc.durationMs * 0.72)}ms`
                            : "opacity 160ms ease 0ms",
                        }}
                      />
                    </g>
                  ))}
                </g>

                {/* Bottom Feedback Portal */}
                <g
                  role="button"
                  tabIndex={0}
                  aria-label="Feedback Portal"
                  transform={`translate(${strataLayout.portalPos.x}, ${strataLayout.portalPos.y})`}
                  className="cursor-pointer outline-none"
                  onPointerEnter={(e) => {
                    if (e.pointerType !== "mouse") return;
                    setHoveredKey(null);
                    setPortalHovered(true);
                  }}
                  onPointerLeave={(e) => {
                    if (e.pointerType === "mouse") setPortalHovered(false);
                  }}
                  onFocus={() => setPortalHovered(true)}
                  onBlur={() => setPortalHovered(false)}
                  onClick={() => {
                    if (suppressClickRef.current) return;
                    if (inspectorOpen) {
                      setInspectTarget({ kind: "ring", ring: "feedback" });
                    } else if (onOpenLogFeedback) {
                      onOpenLogFeedback();
                    } else {
                      const firstFb = compass.feedbackEntries[0];
                      if (firstFb) onSelect({ kind: "feedback", id: firstFb.id });
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      if (inspectorOpen) {
                        setInspectTarget({ kind: "ring", ring: "feedback" });
                      } else if (onOpenLogFeedback) {
                        onOpenLogFeedback();
                      }
                    }
                  }}
                >
                  <circle cx={0} cy={0} r={38} fill="transparent" />
                  <circle
                    cx={0}
                    cy={0}
                    r={portalActive ? 33 : 28}
                    fill="var(--map-evergreen-soft)"
                    stroke="var(--map-evergreen)"
                    strokeWidth={portalActive ? 1.4 : 0.95}
                    strokeDasharray="3 4"
                    opacity={portalActive ? 0.95 : 0.55}
                    className={motionMode === "lively" ? "compass-portal-pulse-lively" : undefined}
                    style={{
                      transition:
                        "r 420ms cubic-bezier(0.22, 1, 0.36, 1), opacity 280ms ease",
                    }}
                  />
                  <circle
                    cx={0}
                    cy={0}
                    r={portalActive ? 23.5 : 20}
                    fill="none"
                    stroke="var(--map-evergreen)"
                    strokeWidth={portalActive ? 1.35 : 0.9}
                    opacity={portalActive ? 0.88 : 0.45}
                    style={{
                      transition:
                        "r 360ms cubic-bezier(0.22, 1, 0.36, 1), opacity 260ms ease",
                    }}
                  />
                  <circle
                    cx={0}
                    cy={0}
                    r={14}
                    fill="url(#compass-portal-core-cs)"
                    stroke="var(--map-evergreen)"
                    strokeWidth={portalActive ? 2 : 1.4}
                  />
                  <g
                    style={{
                      transform: portalActive ? "rotate(220deg)" : "rotate(0deg)",
                      transformOrigin: "0px 0px",
                      transition: "transform 2200ms cubic-bezier(0.22, 1, 0.36, 1)",
                    }}
                  >
                    {[0, 120, 240].map((rot) => (
                      <path
                        key={rot}
                        d="M 0 -11.5 C 7 -10.5 10.5 -3.5 6.8 2.5 C 4.5 6.2 0.8 5.2 0 1.8"
                        transform={`rotate(${rot})`}
                        fill="none"
                        stroke="var(--map-evergreen)"
                        strokeWidth={portalActive ? 1.65 : 1.25}
                        strokeLinecap="round"
                        opacity={portalActive ? 0.96 : 0.72}
                      />
                    ))}
                  </g>
                  <circle cx={0} cy={0} r={3.2} fill="#04070d" />
                  <text
                    x={0}
                    y={42}
                    textAnchor="middle"
                    fontSize={10}
                    fontWeight={650}
                    letterSpacing="0.06em"
                    fill="var(--map-evergreen)"
                    stroke="var(--map-halo)"
                    strokeWidth={3.5}
                    paintOrder="stroke"
                    style={{ textTransform: "uppercase" }}
                    pointerEvents="none"
                  >
                    Feedback Portal
                  </text>
                </g>
              </svg>
            ) : (
            <svg
              ref={svgRef}
              width="100%"
              height="100%"
              viewBox={dynamicViewBox}
              preserveAspectRatio="xMidYMid meet"
              className="block w-full h-full pointer-events-auto touch-none"
              style={{ shapeRendering: "geometricPrecision", textRendering: "geometricPrecision", touchAction: "none" }}
            >
              <defs>
                <radialGradient id="compass-portal-core" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#04070d" stopOpacity="1" />
                  <stop offset="68%" stopColor="#09181b" stopOpacity="0.96" />
                  <stop offset="100%" stopColor="#17524c" stopOpacity="0.7" />
                </radialGradient>
              </defs>

              {/* Ambient Twinkling Starfield */}
              {twinkleStars && (
                <g pointerEvents="none">
                  {ambientStars.map((st) => (
                    <g
                      key={st.id}
                      transform={`translate(${st.x}, ${st.y})`}
                      className={isAnimated ? "compass-star-twinkle" : undefined}
                      style={
                        isAnimated
                          ? ({
                              "--twinkle-dur": `${st.dur}s`,
                              animationDelay: `${st.delay}s`,
                            } as React.CSSProperties)
                          : { opacity: st.accent ? 0.42 : 0.24 }
                      }
                    >
                      {st.cross ? (
                        <path
                          d={`M 0 ${(-st.r * 2.1).toFixed(1)} L ${(st.r * 0.45).toFixed(1)} ${(-st.r * 0.45).toFixed(1)} L ${(st.r * 2.1).toFixed(1)} 0 L ${(st.r * 0.45).toFixed(1)} ${(st.r * 0.45).toFixed(1)} L 0 ${(st.r * 2.1).toFixed(1)} L ${(-st.r * 0.45).toFixed(1)} ${(st.r * 0.45).toFixed(1)} L ${(-st.r * 2.1).toFixed(1)} 0 L ${(-st.r * 0.45).toFixed(1)} ${(-st.r * 0.45).toFixed(1)} Z`}
                          fill={st.accent ? "var(--map-accent)" : "var(--map-text-muted)"}
                        />
                      ) : (
                        <circle
                          cx={0}
                          cy={0}
                          r={st.r}
                          fill={st.accent ? "var(--map-accent)" : "var(--map-text-muted)"}
                        />
                      )}
                    </g>
                  ))}
                </g>
              )}

              {/* Cardinal Crosshairs */}
              <g opacity={0.34} pointerEvents="none">
                {[0, 45, 90, 135].map((deg) => {
                  const a = polar(meaningR + 14, deg);
                  const b = polar(bezelR - 14, deg);
                  const c = polar(meaningR + 14, deg + 180);
                  const d = polar(bezelR - 14, deg + 180);
                  const isCardinal = deg === 0 || deg === 90;
                  return (
                    <g key={deg}>
                      <line
                        x1={a.x}
                        y1={a.y}
                        x2={b.x}
                        y2={b.y}
                        stroke="var(--map-spine)"
                        strokeWidth={isCardinal ? 1 : 0.7}
                        strokeDasharray={isCardinal ? undefined : "3 6"}
                      />
                      <line
                        x1={c.x}
                        y1={c.y}
                        x2={d.x}
                        y2={d.y}
                        stroke="var(--map-spine)"
                        strokeWidth={isCardinal ? 1 : 0.7}
                        strokeDasharray={isCardinal ? undefined : "3 6"}
                      />
                    </g>
                  );
                })}
              </g>

              {/* Concentric Orbital Rings (clickable in 2-pane Inspector mode) */}
              <g>
                {[
                  { r: coreR, key: "core" as const, dash: undefined, label: "Core of Code", litColor: "var(--map-accent)" },
                  { r: starR, key: "stars" as const, dash: "6 5", label: "North Stars", litColor: "var(--map-accent)" },
                  { r: familyR, key: "systems" as const, dash: undefined, label: "Systems", litColor: "var(--map-accent)" },
                  { r: planR, key: "plans" as const, dash: "3 5", label: "Goals & Plans", litColor: "var(--map-accent)" },
                  { r: actionsR, key: "actions" as const, dash: undefined, label: "Actions & Outcomes", litColor: "var(--map-evergreen)" },
                  { r: feedbackR, key: "feedback" as const, dash: "5 5", label: "Feedback Loop", litColor: "var(--map-evergreen)" },
                ].map((ring, ringIdx) => {
                  const isFeedbackTarget = portalActive && ring.key !== "feedback";
                  const ringLit = effectiveRing === ring.key;
                  const activeStroke = isFeedbackTarget
                    ? "var(--map-evergreen)"
                    : ring.litColor;
                  const labelPt = polar(ring.r, -60);
                  return (
                    <g key={ring.key} style={{ transition: "opacity 320ms ease" }}>
                      {inspectorOpen && (
                        <circle
                          cx={0}
                          cy={0}
                          r={ring.r}
                          fill="none"
                          stroke="transparent"
                          strokeWidth={18}
                          className="cursor-pointer"
                          onMouseEnter={() => setHoveredRing(ring.key)}
                          onMouseLeave={() => setHoveredRing(null)}
                          onClick={() => handleRingClick(ring.key)}
                        />
                      )}
                      {(ringLit || isFeedbackTarget) && (
                        <circle
                          cx={0}
                          cy={0}
                          r={ring.r}
                          fill="none"
                          stroke={activeStroke}
                          strokeWidth={ringLit ? 6 : 3.5}
                          opacity={ringLit ? 0.14 : 0.1}
                          pointerEvents="none"
                        />
                      )}
                      <circle
                        data-ring-spin={ring.key}
                        cx={0}
                        cy={0}
                        r={ring.r}
                        fill="none"
                        stroke={
                          ringLit || isFeedbackTarget
                            ? activeStroke
                            : "var(--map-border)"
                        }
                        strokeWidth={ringLit ? 2 : isFeedbackTarget ? 1.4 : 1.05}
                        strokeDasharray={ringLit ? undefined : ring.dash}
                        className={
                          [
                            !ringLit && ringDriftOn && ring.dash && motionMode !== "lively"
                              ? ringIdx % 2 === 0
                                ? "compass-dash-drift"
                                : "compass-dash-drift-rev"
                              : "",
                            ringPulseOn && !isMobile ? "compass-ring-pulse-wave" : "",
                          ]
                            .filter(Boolean)
                            .join(" ") || undefined
                        }
                        style={
                          ringPulseOn
                            ? { animationDelay: `${(ringIdx * 0.48).toFixed(2)}s` }
                            : undefined
                        }
                        opacity={
                          portalActive
                            ? ringLit
                              ? 0.96
                              : 0.62
                            : effectiveRing && !ringLit
                              ? 0.34
                              : 0.92
                        }
                        pointerEvents="none"
                      />
                      <text
                        x={labelPt.x}
                        y={labelPt.y}
                        dy={3}
                        textAnchor="middle"
                        fontSize={inspectorOpen ? 10 : 9}
                        fontWeight={600}
                        letterSpacing="0.09em"
                        fill={
                          ringLit || isFeedbackTarget
                            ? activeStroke
                            : "var(--map-text-muted)"
                        }
                        stroke="var(--map-halo)"
                        strokeWidth={4}
                        paintOrder="stroke"
                        opacity={
                          portalActive
                            ? 0.94
                            : effectiveRing && !ringLit
                              ? 0.3
                              : 0.85
                        }
                        style={{ textTransform: "uppercase" }}
                        pointerEvents="none"
                      >
                        {ring.label}
                      </text>
                    </g>
                  );
                })}

                {/* North Star equilateral celestial triangle */}
                <polygon
                  data-star-triangle="true"
                  points={graph.starTriangle}
                  fill="none"
                  stroke="var(--map-accent)"
                  strokeWidth={effectiveRing === "stars" ? 1.4 : 0.9}
                  strokeDasharray="4 6"
                  opacity={effectiveRing === "stars" ? 0.72 : 0.25}
                  pointerEvents="none"
                />

                {/* Outer Compass Degree Bezel */}
                <circle
                  cx={0}
                  cy={0}
                  r={bezelR}
                  fill="none"
                  stroke="var(--map-border-strong)"
                  strokeWidth={1.1}
                  opacity={0.5}
                  pointerEvents="none"
                />
                {bezelTicks.map((t) => (
                  <line
                    key={t.deg}
                    x1={t.x1}
                    y1={t.y1}
                    x2={t.x2}
                    y2={t.y2}
                    stroke={
                      t.major
                        ? "var(--map-text-secondary)"
                        : "var(--map-border-strong)"
                    }
                    strokeWidth={t.major ? 1.2 : 0.75}
                    opacity={t.major ? 0.62 : 0.38}
                    pointerEvents="none"
                  />
                ))}

                {/* Cardinal Bearings */}
                {[
                  { label: "N · 0°", deg: -90 },
                  { label: "E · 90°", deg: 0 },
                  { label: "S · 180°", deg: 90 },
                  { label: "W · 270°", deg: 180 },
                ].map((b) => {
                  const pt = polar(bezelR + 20, b.deg);
                  return (
                    <text
                      key={b.label}
                      x={pt.x}
                      y={pt.y + 3.5}
                      textAnchor="middle"
                      fontSize={10}
                      fontWeight={600}
                      letterSpacing="0.08em"
                      fill="var(--map-text-muted)"
                      opacity={0.82}
                      pointerEvents="none"
                    >
                      {b.label}
                    </text>
                  );
                })}

                {/* 4 Concentric Core of Code Sub-Rings (Values inner -> Beliefs -> Paradigms -> Principles outer) */}
                {graph.coreSubRings.map((sub) => {
                  const isFeedbackTarget = portalActive;
                  const isCoreLit = effectiveRing === "core";
                  const isSubActive =
                    activeNode?.ring === "core" &&
                    activeNode.coreCategoryId === sub.id;
                  const subStroke = isFeedbackTarget
                    ? "var(--map-evergreen)"
                    : sub.stroke;
                  const labelPt = polar(sub.r, sub.labelAngleDeg);
                  return (
                    <g key={`sub-${sub.id}`}>
                      {inspectorOpen && (
                        <circle
                          cx={0}
                          cy={0}
                          r={sub.r}
                          fill="none"
                          stroke="transparent"
                          strokeWidth={20}
                          className="cursor-pointer"
                          onMouseEnter={() => setHoveredRing("core")}
                          onMouseLeave={() => setHoveredRing(null)}
                          onClick={() => handleRingClick("core")}
                        />
                      )}
                      {(isSubActive || isCoreLit) && (
                        <circle
                          cx={0}
                          cy={0}
                          r={sub.r}
                          fill="none"
                          stroke={subStroke}
                          strokeWidth={isSubActive ? 5.5 : 3}
                          opacity={isSubActive ? 0.18 : 0.08}
                          pointerEvents="none"
                        />
                      )}
                      <circle
                        data-core-subring={sub.id}
                        cx={0}
                        cy={0}
                        r={sub.r}
                        fill="none"
                        stroke={subStroke}
                        strokeWidth={isSubActive ? 1.85 : isCoreLit ? 1.35 : 0.95}
                        strokeDasharray={isSubActive ? undefined : sub.dash}
                        className={
                          [
                            !isSubActive && ringDriftOn && sub.dash && motionMode !== "lively"
                              ? sub.tier % 2 === 0
                                ? "compass-dash-drift"
                                : "compass-dash-drift-rev"
                              : "",
                            ringPulseOn && !isMobile ? "compass-ring-pulse-wave" : "",
                          ]
                            .filter(Boolean)
                            .join(" ") || undefined
                        }
                        style={
                          ringPulseOn
                            ? { animationDelay: `${(0.25 + sub.tier * 0.3).toFixed(2)}s` }
                            : undefined
                        }
                        opacity={
                          portalActive
                            ? 0.56
                            : effectiveRing && !isCoreLit
                              ? 0.24
                              : isSubActive
                                ? 0.96
                                : 0.64
                        }
                        pointerEvents="none"
                      />
                      <g
                        transform={`translate(${labelPt.x.toFixed(1)}, ${labelPt.y.toFixed(1)})`}
                        opacity={
                          portalActive
                            ? 0.9
                            : effectiveRing && !isCoreLit
                              ? 0.28
                              : isSubActive
                                ? 1
                                : 0.84
                        }
                        pointerEvents="none"
                      >
                        <rect
                          x={-28}
                          y={-7.5}
                          width={56}
                          height={15}
                          rx={7.5}
                          fill="var(--map-halo)"
                          opacity={0.85}
                        />
                        <text
                          x={0}
                          y={3}
                          textAnchor="middle"
                          fontSize={7.8}
                          fontWeight={isSubActive || isCoreLit ? 700 : 600}
                          letterSpacing="0.09em"
                          fill={subStroke}
                          style={{ textTransform: "uppercase" }}
                        >
                          {sub.name}
                        </text>
                      </g>
                    </g>
                  );
                })}
              </g>

              {/* Constellation Relationship Arcs (spiral draw-out with traveling spark dot on hover/selection) */}
              <g pointerEvents="none">
                {graph.edges.map((edge, ei) => {
                  const a = graph.nodeByKey.get(edge.from);
                  const b = graph.nodeByKey.get(edge.to);
                  if (!a || !b) return null;

                  const isHighlighted =
                    activeNodeKey !== null &&
                    (edge.from === activeNodeKey || edge.to === activeNodeKey);

                  const stroke =
                    edge.kind === "feedback"
                      ? "var(--map-evergreen)"
                      : isHighlighted
                        ? "var(--map-accent)"
                        : "var(--map-spine)";

                  if (isHighlighted && activeNodeKey) {
                    const fromActive = edge.from === activeNodeKey;
                    const src = fromActive ? a : b;
                    const dst = fromActive ? b : a;
                    const d = describeCurvedPath(
                      src.x,
                      src.y,
                      dst.x,
                      dst.y,
                      edge.kind === "anchor" ? 0 : edge.curvePull ?? 0.22,
                    );
                    const staggerSec = Math.min(0.28, (ei % 8) * 0.035);
                    return (
                      <g key={`${edge.id}-${activeNodeKey}`}>
                        <path
                          data-edge-id={edge.id}
                          d={d}
                          fill="none"
                          stroke={stroke}
                          strokeWidth={1.7}
                          strokeLinecap="round"
                          pathLength={1}
                          className={isAnimated ? "compass-edge-spiral-draw" : undefined}
                          style={
                            isAnimated
                              ? { animationDelay: `${staggerSec.toFixed(3)}s` }
                              : { opacity: 0.84 }
                          }
                        />
                        <circle
                          data-edge-end-dot={edge.id}
                          cx={dst.x}
                          cy={dst.y}
                          r={3.2}
                          fill={stroke}
                          stroke="var(--map-halo)"
                          strokeWidth={1.2}
                          opacity={0.96}
                        />
                      </g>
                    );
                  }

                  if (edge.kind === "anchor") {
                    return (
                      <line
                        key={edge.id}
                        data-edge-id={edge.id}
                        x1={a.x}
                        y1={a.y}
                        x2={b.x}
                        y2={b.y}
                        stroke="var(--map-spine)"
                        strokeWidth={0.7}
                        opacity={activeNodeKey ? 0.05 : 0.16}
                      />
                    );
                  }

                  const d = describeCurvedPath(
                    a.x,
                    a.y,
                    b.x,
                    b.y,
                    edge.curvePull ?? 0.25,
                  );

                  return (
                    <path
                      key={edge.id}
                      data-edge-id={edge.id}
                      d={d}
                      fill="none"
                      stroke={stroke}
                      strokeWidth={0.9}
                      strokeDasharray={edge.kind === "feedback" ? "4 4" : undefined}
                      opacity={
                        activeNodeKey
                          ? 0.04
                          : edge.kind === "feedback"
                            ? 0.24
                            : 0.18
                      }
                    />
                  );
                })}
              </g>

              {/* Center Meaning Sun Node (Gentle pulse when Motion = Calm / Lively) */}
              <g
                role="button"
                tabIndex={0}
                aria-label="Meaning Of Life"
                transform="translate(0,0)"
                className="cursor-pointer outline-none"
                opacity={nodeOpacity(meaningNode)}
                onPointerEnter={(e) => { if (e.pointerType === "mouse") setHoveredKey("meaning"); }}
                onPointerLeave={(e) => { if (e.pointerType === "mouse") setHoveredKey(null); }}
                onClick={() => handleNodeClick(meaningNode)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    handleNodeClick(meaningNode);
                  }
                }}
              >
                {(motionMode === "lively" || activeNodeKey === "meaning") && (
                  <circle
                    cx={0}
                    cy={0}
                    r={meaningR + 12}
                    fill="none"
                    stroke="var(--map-accent)"
                    strokeWidth={activeNodeKey === "meaning" ? 1.5 : 1.2}
                    className={
                      isAnimated
                        ? activeNodeKey === "meaning"
                          ? "compass-node-ripple"
                          : "compass-sun-ripple-lively"
                        : undefined
                    }
                    pointerEvents="none"
                  />
                )}
                {isAnimated && activeNodeKey === "meaning" && (
                  <circle
                    cx={0}
                    cy={0}
                    r={meaningR + 12}
                    fill="none"
                    stroke="var(--map-accent)"
                    strokeWidth={1.15}
                    className="compass-node-ripple-delayed"
                    pointerEvents="none"
                  />
                )}
                {effectiveRing === "meaning" && (
                  <circle
                    cx={0}
                    cy={0}
                    r={meaningR + 22}
                    fill="none"
                    stroke="var(--map-accent)"
                    strokeWidth={5}
                    opacity={0.14}
                  />
                )}
                <circle
                  cx={0}
                  cy={0}
                  r={meaningR + 14}
                  fill="var(--map-accent-soft)"
                  stroke="var(--map-accent)"
                  strokeWidth={
                    effectiveRing === "meaning" || meaningNode.selected ? 1.8 : 0.9
                  }
                  opacity={
                    effectiveRing === "meaning" || meaningNode.selected ? 0.96 : 0.58
                  }
                  className={sunPulseClass}
                />
                <circle
                  cx={0}
                  cy={0}
                  r={meaningR}
                  fill="var(--map-surface)"
                  stroke={
                    effectiveRing === "meaning" || meaningNode.selected
                      ? "var(--map-accent)"
                      : "var(--map-border-strong)"
                  }
                  strokeWidth={
                    effectiveRing === "meaning" || meaningNode.selected ? 2.2 : 1.4
                  }
                />
                <path
                  d="M 0 -54 L 6 -6 L 54 0 L 6 6 L 0 54 L -6 6 L -54 0 L -6 -6 Z"
                  fill="var(--map-accent)"
                  opacity={0.14}
                />
                <text
                  x={0}
                  y={isFull ? -8 : -2}
                  textAnchor="middle"
                  fontSize={inspectorOpen ? 14 : 13}
                  fontWeight={700}
                  letterSpacing="0.02em"
                  fill="var(--map-text-primary)"
                >
                  Meaning
                </text>
                <text
                  x={0}
                  y={isFull ? 9 : 14}
                  textAnchor="middle"
                  fontSize={inspectorOpen ? 11 : 10}
                  fontWeight={500}
                  fill="var(--map-accent)"
                >
                  → Happiness
                </text>
                {isFull && (
                  <text
                    x={0}
                    y={27}
                    textAnchor="middle"
                    fontSize={9}
                    fill="var(--map-text-muted)"
                  >
                    {compass.meaning.linkedNoteIds.length} notes
                  </text>
                )}
              </g>

              {/* All Anchored Orbital Nodes */}
              {graph.nodes
                .filter((n) => n.ring !== "meaning")
                .map((n) => {
                  const isActive = hoveredKey === n.key || Boolean(n.selected);
                  const isRelated =
                    connectedKeys !== null && connectedKeys.has(n.key);
                  const dimOpacity = nodeOpacity(n);
                  const scaledR = n.r * emblemScale;
                  const placement = getLabelPlacement(n.angleDeg, scaledR);
                  const isNorthStar = n.ring === "stars";
                  const isAction = n.ring === "actions";
                  const isFeedback = n.ring === "feedback";

                  return (
                    <g
                      key={n.key}
                      data-node-key={n.key}
                      role="button"
                      tabIndex={0}
                      aria-label={n.title}
                      transform={`translate(${n.x.toFixed(1)}, ${n.y.toFixed(1)})`}
                      opacity={dimOpacity}
                      className="cursor-pointer outline-none"
                      style={{ transition: "opacity 140ms ease" }}
                      onPointerEnter={(e) => { if (e.pointerType === "mouse") setHoveredKey(n.key); }}
                      onPointerLeave={(e) => { if (e.pointerType === "mouse") setHoveredKey(null); }}
                      onClick={() => handleNodeClick(n)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          handleNodeClick(n);
                        }
                      }}
                    >
                      <circle
                        cx={0}
                        cy={0}
                        r={Math.max(isMobile ? 30 : 20, scaledR + (isMobile ? 16 : 8))}
                        fill="transparent"
                      />

                      <g transform={`scale(${emblemScale})`}>
                        {isActive && isAnimated && (
                          <>
                            <circle
                              cx={0}
                              cy={0}
                              r={n.r + 7}
                              fill="none"
                              stroke={
                                n.ring === "core"
                                  ? getCoreCategoryStyle(n.coreTier).stroke
                                  : isFeedback || isAction
                                    ? "var(--map-evergreen)"
                                    : "var(--map-accent)"
                              }
                              strokeWidth={1.35}
                              className="compass-node-ripple"
                              pointerEvents="none"
                            />
                            <circle
                              cx={0}
                              cy={0}
                              r={n.r + 7}
                              fill="none"
                              stroke={
                                n.ring === "core"
                                  ? getCoreCategoryStyle(n.coreTier).stroke
                                  : isFeedback || isAction
                                    ? "var(--map-evergreen)"
                                    : "var(--map-accent)"
                              }
                              strokeWidth={1.0}
                              className="compass-node-ripple-delayed"
                              pointerEvents="none"
                            />
                          </>
                        )}
                        {(isActive || (isRelated && connectedKeys !== null)) && (
                          <circle
                            cx={0}
                            cy={0}
                            r={n.r + 7}
                            fill={
                              n.ring === "core"
                                ? getCoreCategoryStyle(n.coreTier).fillSoft
                                : isFeedback || isAction
                                  ? "var(--map-evergreen-soft)"
                                  : "var(--map-accent-soft)"
                            }
                            stroke={
                              n.ring === "core"
                                ? getCoreCategoryStyle(n.coreTier).stroke
                                : isFeedback || isAction
                                  ? "var(--map-evergreen)"
                                  : "var(--map-accent)"
                            }
                            strokeWidth={1.1}
                            opacity={isActive ? 0.96 : 0.65}
                          />
                        )}
                        {renderNodeGlyph(n, isActive)}
                      </g>

                      {(() => {
                        const baseTitleSize =
                          (isNorthStar ? 12 : isAction ? 11 : 10.5) +
                          (inspectorOpen ? 1 : 0);
                        const titleFontSize = Number((baseTitleSize * labelScale).toFixed(2));
                        const titleLineHeight = Number((titleFontSize * 1.18).toFixed(2));
                        const subFontSize = Number(((inspectorOpen ? 10 : 9.2) * labelScale).toFixed(2));
                        const titleLines =
                          labelOverflowMode === "wrap"
                            ? wrapTextLines(
                                n.title,
                                isFull ? 28 : 20,
                                isFull ? 3 : 2,
                              )
                            : [
                                isFull
                                  ? truncateText(n.title, 42)
                                  : n.shortTitle,
                              ];
                        const subY =
                          placement.subDy + (titleLines.length - 1) * titleLineHeight;
                        return (
                          <>
                            <text
                              data-node-label="title"
                              data-line-height={titleLineHeight}
                              x={placement.dx}
                              y={placement.dy}
                              textAnchor={placement.textAnchor}
                              fontSize={titleFontSize}
                              fontWeight={
                                isNorthStar || isAction || isActive ? 650 : 500
                              }
                              fill={
                                isActive
                                  ? n.ring === "core"
                                    ? getCoreCategoryStyle(n.coreTier).stroke
                                    : isAction || isFeedback
                                      ? "var(--map-evergreen)"
                                      : "var(--map-accent)"
                                  : isNorthStar ||
                                      n.ring === "core" ||
                                      n.ring === "systems"
                                    ? "var(--map-text-primary)"
                                    : "var(--map-text-secondary)"
                              }
                              stroke="var(--map-halo)"
                              strokeWidth={Number((3 * labelScale).toFixed(2))}
                              paintOrder="stroke"
                              pointerEvents="none"
                            >
                              {titleLines.length > 1
                                ? titleLines.map((line, li) => (
                                    <tspan
                                      key={li}
                                      x={placement.dx}
                                      dy={li === 0 ? 0 : titleLineHeight}
                                    >
                                      {line}
                                    </tspan>
                                  ))
                                : titleLines[0]}
                            </text>

                            {isFull && (
                              <text
                                data-node-label="sub"
                                x={placement.dx}
                                y={subY}
                                textAnchor={placement.textAnchor}
                                fontSize={subFontSize}
                                fill="var(--map-text-muted)"
                                stroke="var(--map-halo)"
                                strokeWidth={Number((2.5 * labelScale).toFixed(2))}
                                paintOrder="stroke"
                                pointerEvents="none"
                              >
                                {truncateText(n.subtitle, 36)}
                              </text>
                            )}
                          </>
                        );
                      })()}
                    </g>
                  );
                })}

              {/* Slow Animated Inward Return Lines Spawned by Feedback Portal (pinned when inspecting Feedback) */}
              <g pointerEvents="none">
                {portalArcs.map((arc) => (
                  <g key={arc.id}>
                    <path
                      data-portal-arc={arc.id}
                      d={arc.d}
                      pathLength={100}
                      fill="none"
                      stroke="var(--map-evergreen)"
                      strokeWidth={1.7}
                      strokeLinecap="round"
                      strokeDasharray="100"
                      strokeDashoffset={portalActive ? 0 : 100}
                      opacity={portalActive ? 0.82 : 0}
                      style={{
                        transitionProperty: "stroke-dashoffset, opacity",
                        transitionDuration: portalActive
                          ? `${arc.durationMs}ms, 260ms`
                          : "260ms, 220ms",
                        transitionTimingFunction:
                          "cubic-bezier(0.22, 1, 0.36, 1), ease",
                        transitionDelay: portalActive
                          ? `${arc.delayMs}ms, ${arc.delayMs}ms`
                          : "0ms, 0ms",
                      }}
                    />
                    <circle
                      data-portal-dot={arc.id}
                      cx={arc.tx}
                      cy={arc.ty}
                      r={3.2}
                      fill="var(--map-evergreen)"
                      stroke="var(--map-halo)"
                      strokeWidth={1.2}
                      opacity={portalActive ? 0.96 : 0}
                      style={{
                        transition: portalActive
                          ? `opacity 240ms ease ${arc.delayMs + Math.round(arc.durationMs * 0.72)}ms`
                          : "opacity 160ms ease 0ms",
                      }}
                    />
                  </g>
                ))}
              </g>

              {/* South Feedback Portal */}
              <g
                role="button"
                tabIndex={0}
                aria-label="Feedback Portal"
                transform={`translate(0, ${feedbackR})`}
                className="cursor-pointer outline-none"
                onPointerEnter={(e) => {
                  if (e.pointerType !== "mouse") return;
                  setHoveredKey(null);
                  setPortalHovered(true);
                }}
                onPointerLeave={(e) => {
                  if (e.pointerType === "mouse") setPortalHovered(false);
                }}
                onFocus={() => setPortalHovered(true)}
                onBlur={() => setPortalHovered(false)}
                onClick={() => {
                  if (suppressClickRef.current) return;
                  if (inspectorOpen) {
                    setInspectTarget({ kind: "ring", ring: "feedback" });
                  } else if (onOpenLogFeedback) {
                    onOpenLogFeedback();
                  } else {
                    const firstFb = compass.feedbackEntries[0];
                    if (firstFb) onSelect({ kind: "feedback", id: firstFb.id });
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    if (inspectorOpen) {
                      setInspectTarget({ kind: "ring", ring: "feedback" });
                    } else if (onOpenLogFeedback) {
                      onOpenLogFeedback();
                    }
                  }
                }}
              >
                <circle cx={0} cy={0} r={38} fill="transparent" />
                <circle
                  cx={0}
                  cy={0}
                  r={portalActive ? 33 : 28}
                  fill="var(--map-evergreen-soft)"
                  stroke="var(--map-evergreen)"
                  strokeWidth={portalActive ? 1.4 : 0.95}
                  strokeDasharray="3 4"
                  opacity={portalActive ? 0.95 : 0.55}
                  className={motionMode === "lively" ? "compass-portal-pulse-lively" : undefined}
                  style={{
                    transition:
                      "r 420ms cubic-bezier(0.22, 1, 0.36, 1), opacity 280ms ease",
                  }}
                />
                <circle
                  cx={0}
                  cy={0}
                  r={portalActive ? 23.5 : 20}
                  fill="none"
                  stroke="var(--map-evergreen)"
                  strokeWidth={portalActive ? 1.35 : 0.9}
                  opacity={portalActive ? 0.88 : 0.45}
                  style={{
                    transition:
                      "r 360ms cubic-bezier(0.22, 1, 0.36, 1), opacity 260ms ease",
                  }}
                />
                <circle
                  cx={0}
                  cy={0}
                  r={14}
                  fill="url(#compass-portal-core)"
                  stroke="var(--map-evergreen)"
                  strokeWidth={portalActive ? 2 : 1.4}
                />
                <g
                  style={{
                    transform: portalActive ? "rotate(220deg)" : "rotate(0deg)",
                    transformOrigin: "0px 0px",
                    transition: "transform 2200ms cubic-bezier(0.22, 1, 0.36, 1)",
                  }}
                >
                  {[0, 120, 240].map((rot) => (
                    <path
                      key={rot}
                      d="M 0 -11.5 C 7 -10.5 10.5 -3.5 6.8 2.5 C 4.5 6.2 0.8 5.2 0 1.8"
                      transform={`rotate(${rot})`}
                      fill="none"
                      stroke="var(--map-evergreen)"
                      strokeWidth={portalActive ? 1.65 : 1.25}
                      strokeLinecap="round"
                      opacity={portalActive ? 0.96 : 0.72}
                    />
                  ))}
                </g>
                <circle cx={0} cy={0} r={3.2} fill="#04070d" />
                <text
                  x={0}
                  y={41}
                  textAnchor="middle"
                  fontSize={10}
                  fontWeight={650}
                  letterSpacing="0.06em"
                  fill="var(--map-evergreen)"
                  stroke="var(--map-halo)"
                  strokeWidth={3.5}
                  paintOrder="stroke"
                  style={{ textTransform: "uppercase" }}
                  pointerEvents="none"
                >
                  Feedback Portal
                </text>
              </g>

              {compass.coreCards.length === 0 && (
                <text
                  x={0}
                  y={coreR + 24}
                  textAnchor="middle"
                  fontSize={10.5}
                  fontStyle="italic"
                  fill="var(--map-text-muted)"
                  pointerEvents="none"
                >
                  Add Core Of Code Cards In Flow View To Populate This Ring
                </text>
              )}
            </svg>
            )}
        </div>

        {/* Top-Left: Single Active Ring Indicator Box */}
        <div className="absolute top-3 left-3 max-w-[calc(100%-11.5rem)] z-10 pointer-events-auto">
          {effectiveRing ? (
            <button
              type="button"
              onClick={() => {
                if (inspectorOpen) {
                  setInspectTarget({ kind: "ring", ring: effectiveRing });
                }
              }}
              className={`flex items-center gap-2.5 px-3 py-1.5 rounded-lg border text-left transition-all shadow-sm ${
                inspectorOpen
                  ? "cursor-pointer hover:bg-[var(--map-surface-hover)]"
                  : "cursor-default"
              }`}
              style={{
                backgroundColor: "var(--map-surface)",
                borderColor: "var(--map-border-strong)",
              }}
            >
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: RING_META[effectiveRing].colorVar }}
              />
              <div className="min-w-0 leading-tight">
                <div
                  className="text-[11.5px] font-semibold truncate"
                  style={{ color: "var(--map-text-primary)" }}
                >
                  {RING_META[effectiveRing].label}
                </div>
                <div
                  className="text-[10px] truncate hidden sm:block mt-0.5"
                  style={{ color: "var(--map-text-muted)" }}
                >
                  {RING_META[effectiveRing].subtitle}
                </div>
              </div>
            </button>
          ) : (
            <div
              className="flex items-center gap-2 px-3 py-1.5 rounded-lg border text-[11px]"
              style={{
                backgroundColor: "var(--map-surface)",
                borderColor: "var(--map-border)",
                color: "var(--map-text-muted)",
              }}
            >
              <span
                className="w-1.5 h-1.5 rounded-full shrink-0 opacity-60"
                style={{ backgroundColor: "var(--map-text-muted)" }}
              />
              <span className="truncate">Hover or select a ring</span>
            </div>
          )}
        </div>

        {/* Top-Right: Consolidated Display Popover & Inspector Mode Button */}
        <div className="absolute top-3 right-3 flex items-center gap-1.5 z-20 pointer-events-auto">
          {/* Display Tabbed Popover */}
          <div ref={displayMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setDisplayMenuOpen((prev) => !prev)}
              aria-expanded={displayMenuOpen}
              aria-label="Map Display Options"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-medium cursor-pointer transition-colors hover:bg-[var(--map-surface-hover)]"
              style={{
                backgroundColor: "var(--map-surface)",
                borderColor: displayMenuOpen
                  ? "var(--map-accent)"
                  : "var(--map-border)",
                color: "var(--map-text-primary)",
              }}
            >
              <SlidersHorizontal
                className="w-3.5 h-3.5 shrink-0"
                style={{ color: "var(--map-text-muted)" }}
              />
              <span>Display</span>
            </button>

            {displayMenuOpen && (
              <div
                className="absolute right-0 mt-1.5 w-72 rounded-xl border p-2 shadow-lg z-30 space-y-2.5"
                style={{
                  backgroundColor: "var(--map-surface)",
                  borderColor: "var(--map-border-strong)",
                }}
              >
                {/* Segmented Tabs: Display | Backdrop */}
                <div
                  className="grid grid-cols-2 gap-1 p-0.5 rounded-lg border"
                  style={{
                    backgroundColor: "var(--map-bg)",
                    borderColor: "var(--map-border)",
                  }}
                >
                  {(["display", "backdrop"] as const).map((tab) => {
                    const active = displayTab === tab;
                    return (
                      <button
                        key={tab}
                        type="button"
                        onClick={() => setDisplayTab(tab)}
                        className="py-1 text-[11px] font-medium rounded-md cursor-pointer transition-colors"
                        style={{
                          backgroundColor: active
                            ? "var(--map-accent)"
                            : "transparent",
                          color: active
                            ? "var(--map-accent-fg)"
                            : "var(--map-text-secondary)",
                        }}
                      >
                        {tab === "display" ? "Display" : "Backdrop"}
                      </button>
                    );
                  })}
                </div>

                {displayTab === "display" ? (
                  <div className="space-y-3 px-0.5 pb-0.5">
                    {/* Layout: Orbital | Constellation */}
                    <div className="space-y-1.5">
                      <div
                        className="text-[10.5px] font-semibold uppercase tracking-wider px-0.5"
                        style={{ color: "var(--map-text-muted)" }}
                      >
                        Layout
                      </div>
                      <div
                        className="grid grid-cols-2 gap-1 p-0.5 rounded-lg border"
                        style={{
                          backgroundColor: "var(--map-bg)",
                          borderColor: "var(--map-border)",
                        }}
                      >
                        {(
                          [
                            { id: "orbital", label: "Orbital Rings" },
                            { id: "constellation", label: "Constellation" },
                          ] as const
                        ).map((opt) => {
                          const active = mapLayout === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => selectMapLayout(opt.id)}
                              className="py-1.5 text-[11px] font-medium rounded-md cursor-pointer transition-colors"
                              style={{
                                backgroundColor: active
                                  ? "var(--map-surface)"
                                  : "transparent",
                                color: active
                                  ? "var(--map-text-primary)"
                                  : "var(--map-text-muted)",
                              }}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Labels: Compact | Full */}
                    <div className="space-y-1.5">
                      <div
                        className="text-[10.5px] font-semibold uppercase tracking-wider px-0.5"
                        style={{ color: "var(--map-text-muted)" }}
                      >
                        Labels
                      </div>
                      <div
                        className="grid grid-cols-2 gap-1 p-0.5 rounded-lg border"
                        style={{
                          backgroundColor: "var(--map-bg)",
                          borderColor: "var(--map-border)",
                        }}
                      >
                        {(["compact", "full"] as const).map((mode) => {
                          const active = labelMode === mode;
                          return (
                            <button
                              key={mode}
                              type="button"
                              onClick={() => toggleLabelMode(mode)}
                              className="py-1.5 text-[11px] font-medium rounded-md cursor-pointer transition-colors"
                              style={{
                                backgroundColor: active
                                  ? "var(--map-surface)"
                                  : "transparent",
                                color: active
                                  ? "var(--map-text-primary)"
                                  : "var(--map-text-muted)",
                              }}
                            >
                              {mode === "compact" ? "Compact" : "Full"}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Title Display: Truncate | Wrap */}
                    <div className="space-y-1.5">
                      <div
                        className="text-[10.5px] font-semibold uppercase tracking-wider px-0.5"
                        style={{ color: "var(--map-text-muted)" }}
                      >
                        Node Titles
                      </div>
                      <div
                        className="grid grid-cols-2 gap-1 p-0.5 rounded-lg border"
                        style={{
                          backgroundColor: "var(--map-bg)",
                          borderColor: "var(--map-border)",
                        }}
                      >
                        {(["truncate", "wrap"] as const).map((mode) => {
                          const active = labelOverflowMode === mode;
                          return (
                            <button
                              key={mode}
                              type="button"
                              onClick={() => toggleLabelOverflowMode(mode)}
                              className="py-1.5 text-[11px] font-medium rounded-md cursor-pointer transition-colors"
                              style={{
                                backgroundColor: active
                                  ? "var(--map-surface)"
                                  : "transparent",
                                color: active
                                  ? "var(--map-text-primary)"
                                  : "var(--map-text-muted)",
                              }}
                            >
                              {mode === "truncate" ? "Truncate" : "Wrap"}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Animation: Off | Calm | Lively */}
                    <div className="space-y-1.5">
                      <div
                        className="text-[10.5px] font-semibold uppercase tracking-wider px-0.5"
                        style={{ color: "var(--map-text-muted)" }}
                      >
                        Animation
                      </div>
                      <div
                        className="grid grid-cols-3 gap-1 p-0.5 rounded-lg border"
                        style={{
                          backgroundColor: "var(--map-bg)",
                          borderColor: "var(--map-border)",
                        }}
                      >
                        {(["off", "calm", "lively"] as const).map((mode) => {
                          const active = motionMode === mode;
                          return (
                            <button
                              key={mode}
                              type="button"
                              onClick={() => selectMotionMode(mode)}
                              className="py-1.5 text-[11px] font-medium rounded-md cursor-pointer transition-colors capitalize"
                              style={{
                                backgroundColor: active
                                  ? "var(--map-surface)"
                                  : "transparent",
                                color: active
                                  ? "var(--map-text-primary)"
                                  : "var(--map-text-muted)",
                              }}
                            >
                              {mode}
                            </button>
                          );
                        })}
                      </div>
                      <p
                        className="text-[10.5px] px-0.5"
                        style={{ color: "var(--map-text-muted)" }}
                      >
                        {motionMode === "off"
                          ? "Everything stays static and anchored."
                          : motionMode === "calm"
                            ? "Sun breathes gently; hover or select to trace links."
                            : mapLayout === "constellation"
                              ? "Sun and Feedback portal pulse across the strata."
                              : "Rings and nodes orbit slowly with upright labels."}
                      </p>
                    </div>

                    {/* Speed: Slow | Normal | Brisk */}
                    <div
                      className={`space-y-1.5 transition-opacity ${
                        motionMode === "off" ? "opacity-45 pointer-events-none" : ""
                      }`}
                    >
                      <div
                        className="text-[10.5px] font-semibold uppercase tracking-wider px-0.5"
                        style={{ color: "var(--map-text-muted)" }}
                      >
                        Speed
                      </div>
                      <div
                        className="grid grid-cols-3 gap-1 p-0.5 rounded-lg border"
                        style={{
                          backgroundColor: "var(--map-bg)",
                          borderColor: "var(--map-border)",
                        }}
                      >
                        {(["slow", "normal", "brisk"] as const).map((sp) => {
                          const active = animSpeed === sp;
                          return (
                            <button
                              key={sp}
                              type="button"
                              onClick={() => selectAnimationSpeed(sp)}
                              className="py-1.5 text-[11px] font-medium rounded-md cursor-pointer transition-colors capitalize"
                              style={{
                                backgroundColor: active
                                  ? "var(--map-surface)"
                                  : "transparent",
                                color: active
                                  ? "var(--map-text-primary)"
                                  : "var(--map-text-muted)",
                              }}
                            >
                              {sp}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Ring & Line Flow: Static | Drift | Pulse | Both */}
                    <div
                      className={`space-y-1.5 transition-opacity ${
                        motionMode === "off" ? "opacity-45 pointer-events-none" : ""
                      }`}
                    >
                      <div
                        className="text-[10.5px] font-semibold uppercase tracking-wider px-0.5"
                        style={{ color: "var(--map-text-muted)" }}
                      >
                        Ring &amp; Line Flow
                      </div>
                      <div
                        className="grid grid-cols-4 gap-1 p-0.5 rounded-lg border"
                        style={{
                          backgroundColor: "var(--map-bg)",
                          borderColor: "var(--map-border)",
                        }}
                      >
                        {(["static", "drift", "pulse", "both"] as const).map((flow) => {
                          const active = ringFlowMode === flow;
                          return (
                            <button
                              key={flow}
                              type="button"
                              onClick={() => selectRingFlowMode(flow)}
                              className="py-1.5 text-[10.5px] font-medium rounded-md cursor-pointer transition-colors capitalize"
                              style={{
                                backgroundColor: active
                                  ? "var(--map-surface)"
                                  : "transparent",
                                color: active
                                  ? "var(--map-text-primary)"
                                  : "var(--map-text-muted)",
                              }}
                            >
                              {flow}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Twinkling Stars Toggle */}
                    <button
                      type="button"
                      onClick={toggleTwinkleStars}
                      className="w-full flex items-center justify-between gap-2 px-2 py-2 rounded-lg border cursor-pointer transition-colors hover:bg-[var(--map-surface-hover)]"
                      style={{
                        backgroundColor: "var(--map-bg)",
                        borderColor: "var(--map-border)",
                      }}
                    >
                      <span
                        className="text-[11px] font-medium"
                        style={{ color: "var(--map-text-primary)" }}
                      >
                        Twinkling Stars
                      </span>
                      <span
                        className="w-8 h-4.5 rounded-full p-0.5 transition-colors flex items-center"
                        style={{
                          backgroundColor: twinkleStars
                            ? "var(--map-accent)"
                            : "var(--map-border-strong)",
                          justifyContent: twinkleStars ? "flex-end" : "flex-start",
                        }}
                      >
                        <span
                          className="w-3.5 h-3.5 rounded-full"
                          style={{ backgroundColor: "var(--map-surface)" }}
                        />
                      </span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-0.5 max-h-72 overflow-y-auto pr-0.5">
                    {MAP_BACKGROUND_OPTIONS.map((opt) => {
                      const active = opt.id === bgId;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => selectBg(opt.id)}
                          className="w-full flex items-center gap-2.5 px-2 py-2 rounded-lg text-left cursor-pointer transition-colors hover:bg-[var(--map-surface-hover)]"
                          style={{
                            backgroundColor: active
                              ? "var(--map-accent-soft)"
                              : "transparent",
                          }}
                        >
                          <span
                            className="w-8 h-6 rounded border shrink-0 relative overflow-hidden"
                            style={{
                              background: opt.swatchBackground,
                              borderColor: active
                                ? "var(--map-accent)"
                                : "var(--map-border-strong)",
                            }}
                          >
                            <span
                              className="absolute w-1.5 h-1.5 rounded-full"
                              style={{
                                right: 4,
                                bottom: 4,
                                backgroundColor: opt.swatchAccent,
                              }}
                            />
                          </span>
                          <div className="min-w-0 flex-1">
                            <div
                              className="text-xs font-medium truncate"
                              style={{ color: "var(--map-text-primary)" }}
                            >
                              {opt.label}
                            </div>
                            <div
                              className="text-[10.5px] truncate"
                              style={{ color: "var(--map-text-muted)" }}
                            >
                              {opt.description}
                            </div>
                          </div>
                          {active && (
                            <Check
                              className="w-3.5 h-3.5 shrink-0"
                              style={{ color: "var(--map-accent)" }}
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 2-Pane Inspector Toggle Button */}
          <button
            type="button"
            onClick={toggleInspector}
            aria-pressed={inspectorOpen}
            aria-label="Toggle Inspector Mode"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-medium cursor-pointer transition-colors"
            style={{
              backgroundColor: inspectorOpen
                ? "var(--map-accent)"
                : "var(--map-surface)",
              borderColor: inspectorOpen
                ? "var(--map-accent)"
                : "var(--map-border)",
              color: inspectorOpen
                ? "var(--map-accent-fg)"
                : "var(--map-text-primary)",
            }}
          >
            <PanelRight className="w-3.5 h-3.5 shrink-0" />
            <span>Inspector</span>
          </button>
        </div>

        {/* Bottom-Left: Quiet Floating Caption (No Box, No Counts, Title Case) */}
        <div
          className="absolute bottom-3.5 left-4 max-w-[min(460px,calc(100%-10.5rem))] text-[11.5px] z-10 pointer-events-none truncate flex items-center gap-2"
          style={{
            textShadow: "0 1px 2px var(--map-halo), 0 0 8px var(--map-halo)",
          }}
        >
          <span
            className="w-1.5 h-1.5 rounded-full shrink-0"
            style={{
              backgroundColor: portalActive
                ? "var(--map-evergreen)"
                : activeDotColor,
            }}
          />
          {portalHovered ? (
            <span className="truncate">
              <span
                className="font-semibold"
                style={{ color: "var(--map-text-primary)" }}
              >
                Feedback Portal
              </span>
              <span
                aria-hidden="true"
                className="mx-1.5"
                style={{ color: "var(--map-text-muted)" }}
              >
                ·
              </span>
              <span style={{ color: "var(--map-text-secondary)" }}>
                Feedback Loop Ring
              </span>
              <span
                aria-hidden="true"
                className="mx-1.5"
                style={{ color: "var(--map-text-muted)" }}
              >
                ·
              </span>
              <span style={{ color: "var(--map-evergreen)" }}>
                {inspectorOpen ? "Click To Inspect Ring" : "Click To Log Feedback"}
              </span>
            </span>
          ) : activeNode ? (
            <span className="truncate">
              <span
                className="font-semibold"
                style={{ color: "var(--map-text-primary)" }}
              >
                {toTitleCase(activeNode.title)}
              </span>
              <span
                aria-hidden="true"
                className="mx-1.5"
                style={{ color: "var(--map-text-muted)" }}
              >
                ·
              </span>
              <span style={{ color: "var(--map-text-secondary)" }}>
                {toTitleCase(activeNode.layerLabel)}
              </span>
              <span
                aria-hidden="true"
                className="mx-1.5"
                style={{ color: "var(--map-text-muted)" }}
              >
                ·
              </span>
              <span style={{ color: "var(--map-accent)" }}>
                {toTitleCase(
                  inspectorOpen ? activeNode.inspectHint : activeNode.hint,
                )}
              </span>
            </span>
          ) : (
            <span style={{ color: "var(--map-text-secondary)" }}>
              {inspectorOpen
                ? "Click Any Node Or Ring To Edit"
                : "Drag To Pan · Scroll To Zoom · Click Any Node"}
            </span>
          )}
        </div>

        {/* Bottom-right Zoom Controls (tuck smoothly above collapsed sheet or hide when sheet covers bottom on mobile) */}
        {!(isMobile && inspectorOpen && sheetSnap !== "collapsed") && (
          <div
            className={`absolute right-3 flex items-center p-0.5 rounded-lg border z-10 pointer-events-auto transition-[bottom] duration-200 ${
              isMobile && inspectorOpen && sheetSnap === "collapsed"
                ? "bottom-[64px]"
                : "bottom-3"
            }`}
            style={{
              backgroundColor: "var(--map-surface)",
              borderColor: "var(--map-border)",
            }}
          >
            <button
              type="button"
              onClick={() => stepZoom(0.84)}
              title="Zoom out"
              aria-label="Zoom out"
              className="p-1.5 rounded-md cursor-pointer transition-colors hover:bg-[var(--map-surface-hover)]"
              style={{ color: "var(--map-text-secondary)" }}
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => fitToViewport()}
              title="Reset zoom to fit map"
              aria-label="Reset zoom to fit map"
              className="px-2 py-1 text-[11px] font-medium tabular-nums rounded-md cursor-pointer transition-colors hover:bg-[var(--map-surface-hover)] min-w-[44px]"
              style={{ color: "var(--map-text-primary)" }}
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              type="button"
              onClick={() => stepZoom(1.19)}
              title="Zoom in"
              aria-label="Zoom in"
              className="p-1.5 rounded-md cursor-pointer transition-colors hover:bg-[var(--map-surface-hover)]"
              style={{ color: "var(--map-text-secondary)" }}
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
            <div
              className="w-px h-4 mx-0.5"
              style={{ backgroundColor: "var(--map-border)" }}
            />
            <button
              type="button"
              onClick={() => fitToViewport()}
              title="Fit map in view"
              aria-label="Fit map in view"
              className="p-1.5 rounded-md cursor-pointer transition-colors hover:bg-[var(--map-surface-hover)]"
              style={{ color: "var(--map-text-secondary)" }}
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Right Pane on desktop (40% side-by-side) / Slide-up Bottom Sheet overlay on mobile */}
      {inspectorOpen && (
        <aside
          className={`flex flex-col border-t lg:border-t-0 lg:border-l overflow-hidden shrink-0 ${
            isMobile
              ? `absolute inset-x-0 bottom-0 z-30 rounded-t-2xl shadow-2xl transition-[height] duration-200 ease-out ${
                  sheetSnap === "collapsed"
                    ? "h-[52px]"
                    : sheetSnap === "expanded"
                      ? "h-[88%]"
                      : "h-[54%]"
                }`
              : "h-full w-[40%] min-h-0"
          }`}
          style={{
            borderColor: "var(--border-subtle)",
            backgroundColor: "var(--bg-surface)",
          }}
        >
          {isMobile && (
            <button
              type="button"
              aria-label="Resize inspector sheet"
              onPointerDown={(e) => {
                sheetDragRef.current = { active: true, startY: e.clientY, moved: false };
                try {
                  e.currentTarget.setPointerCapture(e.pointerId);
                } catch {
                  // ignore
                }
              }}
              onPointerMove={(e) => {
                if (sheetDragRef.current.active && Math.abs(e.clientY - sheetDragRef.current.startY) > 10) {
                  sheetDragRef.current.moved = true;
                }
              }}
              onPointerUp={(e) => {
                if (!sheetDragRef.current.active) return;
                const dy = e.clientY - sheetDragRef.current.startY;
                const moved = sheetDragRef.current.moved;
                sheetDragRef.current.active = false;
                try {
                  e.currentTarget.releasePointerCapture(e.pointerId);
                } catch {
                  // ignore
                }
                if (!moved) {
                  setSheetSnap((prev) =>
                    prev === "collapsed" ? "half" : prev === "half" ? "expanded" : "half",
                  );
                  return;
                }
                if (dy < -42) {
                  setSheetSnap((prev) => (prev === "collapsed" ? "half" : "expanded"));
                } else if (dy > 42) {
                  setSheetSnap((prev) => (prev === "expanded" ? "half" : "collapsed"));
                }
              }}
              onPointerCancel={() => {
                sheetDragRef.current.active = false;
              }}
              className="w-full py-2 px-4 flex flex-col items-center justify-center shrink-0 cursor-grab active:cursor-grabbing border-b touch-none"
              style={{
                borderColor: sheetSnap === "collapsed" ? "transparent" : "var(--border-subtle)",
                backgroundColor: "var(--bg-surface)",
              }}
            >
              <span
                className="w-10 h-1 rounded-full"
                style={{ backgroundColor: "var(--border-strong)" }}
              />
              {sheetSnap === "collapsed" && (
                <span
                  className="text-[11px] font-medium mt-1"
                  style={{ color: "var(--text-secondary)" }}
                >
                  Tap or swipe up to inspect
                </span>
              )}
            </button>
          )}
          <div className={isMobile && sheetSnap === "collapsed" ? "hidden" : "flex-1 min-h-0 flex flex-col overflow-hidden"}>
            <CompassMapInspectorPane
              compass={compass}
              target={inspectTarget}
              families={families}
              skills={skills}
              resources={resources}
              lists={lists}
              listItems={listItems}
              notes={notes}
              focusCount={focusCount}
              recentLogsCount={recentLogsCount}
              achievementsCount={achievementsCount}
              onSelectTarget={setInspectTarget}
              onClosePane={closeInspector}
              onUpdateCompass={onUpdateCompass}
              onOpenAddCard={onOpenAddCard}
              onOpenLogFeedback={onOpenLogFeedback}
              onJumpToFamily={onJumpToFamily}
              onJumpToList={onJumpToList}
              onJumpToNote={onJumpToNote}
              onJumpToView={onJumpToView}
              onToast={onToast}
            />
          </div>
        </aside>
      )}
    </div>
  );
};
