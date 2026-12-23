import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Minus, Plus, RotateCcw } from "lucide-react";
import {
  SKILL_LEVEL_LABELS,
  SKILL_STATUS_LABELS,
  type LevelUpSkillNode,
} from "../../types/levelUp";
import {
  getSkillAccentColor,
  SKILL_LEVEL_SHORT,
  SkillRankEmblem,
} from "./SkillRankEmblem";

export type SkillGroupBy = "domain" | "family" | "status";
export type SkillDensity = "compact" | "comfortable";

interface SkillTreeConstellationMapProps {
  skills: LevelUpSkillNode[];
  groupBy: SkillGroupBy;
  density: SkillDensity;
  showBadges: boolean;
  selectedSkillId: string | null;
  proofCountBySkill: Map<string, number>;
  resourceCountBySkill: Map<string, number>;
  onSelectSkill: (id: string) => void;
}

interface PositionedNode {
  skill: LevelUpSkillNode;
  x: number;
  y: number;
  groupKey: string;
}

interface ClusterCircle {
  key: string;
  label: string;
  cx: number;
  cy: number;
  radius: number;
  count: number;
}

function getGroupKey(sk: LevelUpSkillNode, groupBy: SkillGroupBy): string {
  if (groupBy === "family") return sk.family;
  if (groupBy === "status") return SKILL_STATUS_LABELS[sk.status];
  return sk.domain;
}

const VIEW_W = 1200;
const VIEW_H = 820;

export const SkillTreeConstellationMap: React.FC<SkillTreeConstellationMapProps> = ({
  skills,
  groupBy,
  density,
  showBadges,
  selectedSkillId,
  proofCountBySkill,
  resourceCountBySkill,
  onSelectSkill,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const zoomRef = useRef(zoom);
  const panRef = useRef(pan);
  zoomRef.current = zoom;
  panRef.current = pan;

  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const gestureRef = useRef<{
    type: "pan" | "pinch";
    startPan: { x: number; y: number };
    startZoom: number;
    startClient: { x: number; y: number };
    startDist: number;
    moved: boolean;
  } | null>(null);

  const layout = useMemo(() => {
    const groups = new Map<string, LevelUpSkillNode[]>();
    for (const sk of skills) {
      const k = getGroupKey(sk, groupBy);
      const list = groups.get(k);
      if (list) list.push(sk);
      else groups.set(k, [sk]);
    }

    const entries = Array.from(groups.entries()).sort((a, b) =>
      a[0].localeCompare(b[0]),
    );
    const count = Math.max(1, entries.length);
    const centerX = VIEW_W / 2;
    const centerY = VIEW_H / 2;

    const clusters: ClusterCircle[] = [];
    const nodes: PositionedNode[] = [];

    const ringRadius =
      count === 1
        ? 0
        : count <= 3
          ? 245
          : count <= 6
            ? 300
            : Math.min(430, 260 + count * 18);

    const nodeGap = density === "compact" ? 56 : 70;

    entries.forEach(([key, groupSkills], idx) => {
      const angle = count === 1 ? 0 : (idx / count) * Math.PI * 2 - Math.PI / 2;
      const cx = count === 1 ? centerX : centerX + Math.cos(angle) * ringRadius;
      const cy = count === 1 ? centerY : centerY + Math.sin(angle) * ringRadius;

      const sorted = groupSkills.slice().sort((a, b) => a.name.localeCompare(b.name));
      const n = sorted.length;
      const clusterRadius =
        n <= 1
          ? 74
          : Math.min(180, Math.max(92, Math.sqrt(n) * (nodeGap * 0.85) + 46));

      clusters.push({
        key,
        label: key,
        cx,
        cy,
        radius: clusterRadius,
        count: n,
      });

      sorted.forEach((sk, i) => {
        if (n === 1) {
          nodes.push({ skill: sk, x: cx, y: cy, groupKey: key });
          return;
        }
        // Golden-angle spiral inside each constellation cluster
        const frac = (i + 0.65) / n;
        const r = Math.sqrt(frac) * (clusterRadius - 32);
        const theta = i * 2.399963229728653;
        nodes.push({
          skill: sk,
          x: cx + Math.cos(theta) * r,
          y: cy + Math.sin(theta) * r,
          groupKey: key,
        });
      });
    });

    const posById = new Map<string, PositionedNode>();
    for (const node of nodes) posById.set(node.skill.id, node);

    const edges: Array<{
      key: string;
      from: PositionedNode;
      to: PositionedNode;
    }> = [];
    for (const node of nodes) {
      const pid = node.skill.parentSkillId;
      if (!pid || pid === node.skill.id) continue;
      const parent = posById.get(pid);
      if (!parent) continue;
      edges.push({ key: `${pid}->${node.skill.id}`, from: parent, to: node });
    }

    return { clusters, nodes, edges };
  }, [skills, groupBy, density]);

  const activeFocusId = hoveredId ?? selectedSkillId;
  const connectedIds = useMemo(() => {
    const set = new Set<string>();
    if (!activeFocusId) return set;
    set.add(activeFocusId);
    for (const e of layout.edges) {
      if (e.from.skill.id === activeFocusId) set.add(e.to.skill.id);
      if (e.to.skill.id === activeFocusId) set.add(e.from.skill.id);
    }
    return set;
  }, [activeFocusId, layout.edges]);

  const applyViewBox = useCallback((nextZoom: number, nextPan: { x: number; y: number }) => {
    const el = svgRef.current;
    if (!el) return;
    const z = Number.isFinite(nextZoom) ? Math.max(0.45, Math.min(2.8, nextZoom)) : 1;
    const px = Number.isFinite(nextPan.x) ? nextPan.x : 0;
    const py = Number.isFinite(nextPan.y) ? nextPan.y : 0;
    const vw = VIEW_W / z;
    const vh = VIEW_H / z;
    const vx = VIEW_W / 2 - vw / 2 - px;
    const vy = VIEW_H / 2 - vh / 2 - py;
    el.setAttribute("viewBox", `${vx.toFixed(2)} ${vy.toFixed(2)} ${vw.toFixed(2)} ${vh.toFixed(2)}`);
  }, []);

  useEffect(() => {
    applyViewBox(zoom, pan);
  }, [zoom, pan, applyViewBox]);

  useEffect(() => {
    const el = svgRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const factor = Math.exp(-e.deltaY * 0.0014);
      const nextZoom = Math.max(0.45, Math.min(2.8, zoomRef.current * factor));
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const fx = (e.clientX - rect.left) / rect.width - 0.5;
      const fy = (e.clientY - rect.top) / rect.height - 0.5;
      const oldW = VIEW_W / zoomRef.current;
      const oldH = VIEW_H / zoomRef.current;
      const newW = VIEW_W / nextZoom;
      const newH = VIEW_H / nextZoom;
      const nextPan = {
        x: panRef.current.x + fx * (newW - oldW),
        y: panRef.current.y + fy * (newH - oldH),
      };
      zoomRef.current = nextZoom;
      panRef.current = nextPan;
      applyViewBox(nextZoom, nextPan);
      setZoom(nextZoom);
      setPan(nextPan);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [applyViewBox]);

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if ((e.target as Element).closest?.("[data-skill-node='true']")) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
    const pts = Array.from(pointersRef.current.values());
    if (pts.length === 1) {
      gestureRef.current = {
        type: "pan",
        startPan: { ...panRef.current },
        startZoom: zoomRef.current,
        startClient: { x: e.clientX, y: e.clientY },
        startDist: 0,
        moved: false,
      };
    } else if (pts.length >= 2) {
      const dx = pts[1].x - pts[0].x;
      const dy = pts[1].y - pts[0].y;
      gestureRef.current = {
        type: "pinch",
        startPan: { ...panRef.current },
        startZoom: zoomRef.current,
        startClient: {
          x: (pts[0].x + pts[1].x) / 2,
          y: (pts[0].y + pts[1].y) / 2,
        },
        startDist: Math.max(10, Math.hypot(dx, dy)),
        moved: true,
      };
    }
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!pointersRef.current.has(e.pointerId) || !gestureRef.current) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const el = svgRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const g = gestureRef.current;
    const pts = Array.from(pointersRef.current.values());
    if (g.type === "pinch" && pts.length >= 2) {
      const dist = Math.max(10, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
      const nextZoom = Math.max(0.45, Math.min(2.8, g.startZoom * (dist / g.startDist)));
      const midX = (pts[0].x + pts[1].x) / 2;
      const midY = (pts[0].y + pts[1].y) / 2;
      const dx = ((midX - g.startClient.x) / rect.width) * (VIEW_W / nextZoom);
      const dy = ((midY - g.startClient.y) / rect.height) * (VIEW_H / nextZoom);
      const nextPan = { x: g.startPan.x + dx, y: g.startPan.y + dy };
      zoomRef.current = nextZoom;
      panRef.current = nextPan;
      applyViewBox(nextZoom, nextPan);
      return;
    }

    const dxPx = e.clientX - g.startClient.x;
    const dyPx = e.clientY - g.startClient.y;
    if (Math.hypot(dxPx, dyPx) > 3) g.moved = true;
    const dx = (dxPx / rect.width) * (VIEW_W / zoomRef.current);
    const dy = (dyPx / rect.height) * (VIEW_H / zoomRef.current);
    const nextPan = { x: g.startPan.x + dx, y: g.startPan.y + dy };
    panRef.current = nextPan;
    applyViewBox(zoomRef.current, nextPan);
  };

  const handlePointerEnd = (e: React.PointerEvent<SVGSVGElement>) => {
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size === 0) {
      gestureRef.current = null;
      setZoom(zoomRef.current);
      setPan({ ...panRef.current });
    }
  };

  const resetCamera = () => {
    zoomRef.current = 1;
    panRef.current = { x: 0, y: 0 };
    setZoom(1);
    setPan({ x: 0, y: 0 });
    applyViewBox(1, { x: 0, y: 0 });
  };

  const vw = VIEW_W / zoom;
  const vh = VIEW_H / zoom;
  const vx = VIEW_W / 2 - vw / 2 - pan.x;
  const vy = VIEW_H / 2 - vh / 2 - pan.y;

  return (
    <div
      className="relative flex-1 min-h-0 overflow-hidden select-none"
      style={{ backgroundColor: "var(--bg-canvas)" }}
    >
      <svg
        ref={svgRef}
        className="w-full h-full block cursor-grab active:cursor-grabbing"
        style={{ touchAction: "none" }}
        viewBox={`${vx} ${vy} ${vw} ${vh}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        onLostPointerCapture={handlePointerEnd}
      >
        <defs>
          <radialGradient id="skillConstellationBg" cx="50%" cy="50%" r="55%">
            <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.06" />
            <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
          </radialGradient>
        </defs>

        <circle cx={VIEW_W / 2} cy={VIEW_H / 2} r={540} fill="url(#skillConstellationBg)" />

        {/* Orbital guide ring */}
        {layout.clusters.length > 1 && (
          <circle
            cx={VIEW_W / 2}
            cy={VIEW_H / 2}
            r={Math.hypot(
              layout.clusters[0].cx - VIEW_W / 2,
              layout.clusters[0].cy - VIEW_H / 2,
            )}
            fill="none"
            stroke="var(--border-subtle)"
            strokeDasharray="4 6"
            strokeWidth={1}
            opacity={0.75}
          />
        )}

        {/* Cluster rings */}
        {layout.clusters.map((cl) => (
          <g key={cl.key}>
            <circle
              cx={cl.cx}
              cy={cl.cy}
              r={cl.radius}
              fill="var(--bg-surface)"
              fillOpacity={0.55}
              stroke="var(--border-subtle)"
              strokeWidth={1}
            />
            <text
              x={cl.cx}
              y={cl.cy - cl.radius - 10}
              textAnchor="middle"
              fontSize={12}
              fontWeight={600}
              fill="var(--text-secondary)"
            >
              {cl.label}
              {showBadges ? ` · ${cl.count}` : ""}
            </text>
          </g>
        ))}

        {/* Parent / Sub-skill curves */}
        {layout.edges.map((edge) => {
          const isHot =
            Boolean(activeFocusId) &&
            (edge.from.skill.id === activeFocusId ||
              edge.to.skill.id === activeFocusId);
          const dimmed = Boolean(activeFocusId) && !isHot;
          const mx = (edge.from.x + edge.to.x) / 2;
          const my = (edge.from.y + edge.to.y) / 2 - 20;
          return (
            <path
              key={edge.key}
              d={`M ${edge.from.x} ${edge.from.y} Q ${mx} ${my} ${edge.to.x} ${edge.to.y}`}
              fill="none"
              stroke={isHot ? "var(--accent)" : "var(--border-strong)"}
              strokeWidth={isHot ? 2 : 1.1}
              opacity={dimmed ? 0.14 : isHot ? 0.95 : 0.45}
            />
          );
        })}

        {/* Skill Nodes */}
        {layout.nodes.map((node) => {
          const sk = node.skill;
          const isSelected = selectedSkillId === sk.id;
          const isHot = activeFocusId === sk.id;
          const dimmed = Boolean(activeFocusId) && !connectedIds.has(sk.id);
          const accent = getSkillAccentColor(sk.status);
          const proof = proofCountBySkill.get(sk.id) ?? 0;
          const resCount = resourceCountBySkill.get(sk.id) ?? 0;
          const nodeR = density === "compact" ? 13 : 17;

          return (
            <g
              key={sk.id}
              data-skill-node="true"
              transform={`translate(${node.x}, ${node.y})`}
              opacity={dimmed ? 0.25 : 1}
              className="cursor-pointer"
              onMouseEnter={() => setHoveredId(sk.id)}
              onMouseLeave={() => setHoveredId((prev) => (prev === sk.id ? null : prev))}
              onClick={(e) => {
                e.stopPropagation();
                onSelectSkill(sk.id);
              }}
            >
              <title>{`${sk.name} · ${SKILL_STATUS_LABELS[sk.status]} · ${SKILL_LEVEL_LABELS[sk.level]}`}</title>
              {(isSelected || isHot) && (
                <circle
                  r={nodeR + 6}
                  fill={accent}
                  fillOpacity={0.14}
                  stroke={accent}
                  strokeWidth={1.5}
                />
              )}
              <circle
                r={nodeR}
                fill="var(--bg-elevated)"
                stroke={isSelected ? "var(--accent)" : accent}
                strokeWidth={isSelected ? 2.2 : 1.4}
                strokeDasharray={sk.status === "locked" ? "3 2" : undefined}
              />
              <foreignObject
                x={-nodeR}
                y={-nodeR}
                width={nodeR * 2}
                height={nodeR * 2}
                style={{ pointerEvents: "none" }}
              >
                <div className="w-full h-full flex items-center justify-center">
                  <SkillRankEmblem
                    level={sk.level}
                    status={sk.status}
                    size={density === "compact" ? 14 : 17}
                  />
                </div>
              </foreignObject>
              <text
                y={nodeR + 13}
                textAnchor="middle"
                fontSize={density === "compact" ? 10 : 11}
                fontWeight={isSelected ? 600 : 500}
                fill="var(--text-primary)"
              >
                {sk.name.length > 18 ? `${sk.name.slice(0, 17)}…` : sk.name}
              </text>
              {showBadges && (
                <text
                  y={nodeR + 25}
                  textAnchor="middle"
                  fontSize={9}
                  fill="var(--text-muted)"
                >
                  {SKILL_LEVEL_SHORT[sk.level]}
                  {proof > 0 ? ` · ${proof}p` : ""}
                  {resCount > 0 ? ` · ${resCount}r` : ""}
                </text>
              )}
            </g>
          );
        })}
      </svg>

      {/* Quiet Zoom Controls */}
      <div
        className="absolute bottom-4 right-4 flex items-center gap-1 p-1 rounded-xl border"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-subtle)",
          boxShadow: "var(--shadow-popover)",
        }}
      >
        <button
          type="button"
          onClick={() => setZoom((z) => Math.max(0.45, Number((z / 1.2).toFixed(2))))}
          className="w-7 h-7 rounded-lg flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer"
          style={{ color: "var(--text-secondary)" }}
          aria-label="Zoom out"
        >
          <Minus className="w-3.5 h-3.5" />
        </button>
        <span
          className="px-1.5 text-[11px] font-mono tabular-nums"
          style={{ color: "var(--text-muted)" }}
        >
          {Math.round(zoom * 100)}%
        </span>
        <button
          type="button"
          onClick={() => setZoom((z) => Math.min(2.8, Number((z * 1.2).toFixed(2))))}
          className="w-7 h-7 rounded-lg flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer"
          style={{ color: "var(--text-secondary)" }}
          aria-label="Zoom in"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={resetCamera}
          className="w-7 h-7 rounded-lg flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer"
          style={{ color: "var(--text-secondary)" }}
          aria-label="Reset map view"
          title="Reset view"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
