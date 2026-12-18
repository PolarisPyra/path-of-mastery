"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CornersOutIcon as Fit,
  CrosshairIcon as Crosshair,
  MinusIcon as Minus,
  PlusIcon as Plus,
  SpinnerGapIcon as Loader2,
} from "@phosphor-icons/react";
import { AttachedBuildElement } from "@/lib/api";

/*
 * PoE 2 passive tree drawn from Grinding Gear Games' official export
 * (github.com/grindinggear/poe2-skilltree-export), converted by
 * backend/scripts/import_official_tree.py into public/passive-tree/.
 *
 * Everything is drawn in world units (the export's coordinates) through the canvas transform.
 * Sprite sheets are stored at half resolution (sheet.scale = 0.5), so a sprite covers
 * w / scale world units, its in-game size. Curved connections use the exact arc centre from
 * the export instead of guessing orbits.
 *
 * Speed: the data and the main sprite sheets are preloaded when the app starts
 * (preloadPassiveTree) and decoded off the main thread with createImageBitmap. Zoomed-out views
 * are blitted from a cached overview bitmap; closer views cull to the viewport and draw tiny
 * nodes as plain dots.
 */

type Sprite = [sheet: number, x: number, y: number, w: number, h: number];
type Kind = "normal" | "notable" | "keystone" | "jewel" | "start" | "ascStart" | "mastery";
interface TNode {
  id: string; x: number; y: number; k: Kind; g: number;
  n?: string; i?: string; s?: string[]; f?: string[];
  a?: string; b?: 1; mc?: 1; attr?: 1; lock?: string; cls?: string[]; fx?: string;
}
type Edge = [string, string] | [string, string, number, number, number];
interface TreeData {
  version: string;
  bounds: [number, number, number, number];
  sheets: { file: string; scale: number }[];
  sprites: Record<string, Sprite>;
  classes: { name: string; art: string | null; ascendancies: { id: string; name: string; art: string | null; x?: number; y?: number }[] }[];
  nodes: TNode[];
  edges: Edge[];
}

interface PassiveTreeCanvasProps {
  selectedIds: string[];
  onSelectElement: (el: AttachedBuildElement) => void;
  className?: string;
  ascendancy?: string;
  /** Free text (such as the build title) searched for an ascendancy or class name when the others are empty. */
  hint?: string;
}

/* ---------- Shared loading (module level, so it survives tab switches and starts early) ---------- */

const BASE = "/passive-tree/";
const CORE_SHEETS = ["frame.webp", "skills.webp", "skills-disabled.webp", "group-background.webp", "mastery-effect-disabled.webp", "mastery-effect-active.webp", "jewel.webp"];

let treePromise: Promise<TreeData> | null = null;
const loadTree = () => (treePromise ??= fetch(BASE + "tree.json").then(r => {
  if (!r.ok) throw new Error(`tree.json ${r.status}`);
  return r.json() as Promise<TreeData>;
}).catch(e => { treePromise = null; throw e; }));

type Bitmap = ImageBitmap | HTMLImageElement;
/**
 * A decoded sprite sheet. The class/ascendancy art sheets are huge (3000 px and up) and cost
 * several ms each to upload to the GPU, so those also get a quarter-size copy ("mip") for
 * zoomed-out drawing. Their full-size version is decoded only when the view zooms in that far.
 */
interface SheetEntry { blob: Blob; full?: Bitmap; mip?: Bitmap; k: number; fullPending?: boolean }
const sheetCache = new Map<string, SheetEntry>();
const sheetRequested = new Set<string>();
const sheetListeners = new Set<() => void>();
const MIP_K = 0.25;
const notify = () => sheetListeners.forEach(f => f());

function decode(blob: Blob, resize?: [number, number]): Promise<Bitmap> {
  if (typeof createImageBitmap === "function") {
    return resize
      ? createImageBitmap(blob, { resizeWidth: resize[0], resizeHeight: resize[1], resizeQuality: "medium" })
      : createImageBitmap(blob);
  }
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = URL.createObjectURL(blob);
  });
}

/** Sheet pixel size, taken from the furthest sprite edge (the atlases are packed from 0,0). */
const sheetDims = new WeakMap<TreeData, Map<string, [number, number]>>();
function dimsOf(tree: TreeData, file: string): [number, number] | undefined {
  let m = sheetDims.get(tree);
  if (!m) {
    m = new Map();
    for (const s of Object.values(tree.sprites)) {
      const f = tree.sheets[s[0]].file;
      const d = m.get(f) ?? [0, 0];
      m.set(f, [Math.max(d[0], s[1] + s[3]), Math.max(d[1], s[2] + s[4])]);
    }
    sheetDims.set(tree, m);
  }
  return m.get(file);
}

function loadSheet(file: string, dims?: [number, number]) {
  if (sheetRequested.has(file)) return;
  sheetRequested.add(file);
  const big = !!dims && Math.max(dims[0], dims[1]) >= 2500 && typeof createImageBitmap === "function";
  fetch(BASE + file)
    .then(r => { if (!r.ok) throw new Error(file); return r.blob(); })
    .then(async blob => {
      if (big && dims) {
        const mip = await decode(blob, [Math.round(dims[0] * MIP_K), Math.round(dims[1] * MIP_K)]);
        sheetCache.set(file, { blob, mip, k: MIP_K });
      } else {
        sheetCache.set(file, { blob, full: await decode(blob), k: 1 });
      }
      notify();
    })
    .catch(() => { /* leave it requested so a missing sheet is not refetched every frame */ });
}

/**
 * Bitmap to draw a sprite of source width srcW at destPx device pixels, plus the factor that maps
 * sheet coordinates into it. Falls back to the mip while the full-size art decodes.
 */
function bitmapFor(file: string, srcW: number, destPx: number): [Bitmap, number] | null {
  const e = sheetCache.get(file);
  if (!e) return null;
  if (e.full) return [e.full, 1];
  if (!e.mip) return null;
  if (destPx > srcW * e.k * 1.3 && !e.fullPending) {
    e.fullPending = true;
    decode(e.blob).then(bm => { e.full = bm; notify(); }).catch(() => {});
  }
  return [e.mip, e.k];
}

/** Start fetching the tree data and its sprite sheets in the background. Safe to call often. */
export function preloadPassiveTree() {
  loadTree().then(tree => {
    for (const f of CORE_SHEETS) loadSheet(f, dimsOf(tree, f));
    // Class art next: the overview shows every ascendancy, so having them ready avoids a second build.
    for (const s of tree.sheets) if (!CORE_SHEETS.includes(s.file)) loadSheet(s.file, dimsOf(tree, s.file));
  }).catch(() => {});
}

/* ---------- Drawing constants ---------- */

const HIT_RADIUS: Partial<Record<Kind, number>> = { normal: 42, notable: 64, keystone: 92, jewel: 64, ascStart: 44 };
const LINE = { normal: "#3a342b", partial: "#8a7346", active: "#e4c27a" };
const DOT = { off: "#5d5546", can: "#9b8458", on: "#f0cf86" };
const MIN_SCALE = 0.012;
const MAX_SCALE = 0.9;
/** Below this many device pixels per world unit the cached overview bitmap is used. */
const OVERVIEW_SCALE = 0.04;
const OVERVIEW_MARGIN = 1700;

const KIND_LABEL: Record<Kind, string> = {
  normal: "Passive", notable: "Notable", keystone: "Keystone", jewel: "Jewel Socket",
  start: "Class Start", ascStart: "Ascendancy", mastery: "Mastery",
};

/* Precomputed draw lists, rebuilt only when the data or the allocation changes. */
interface SpriteDraw { sp: Sprite; x: number; y: number; alpha: number; size?: number; rot?: number }
interface NodeDraw { x: number; y: number; half: number; icon: Sprite | null; frame: Sprite | null; dot: string }
interface EdgeDraw { x0: number; y0: number; x1: number; y1: number; ax: number; ay: number; bx: number; by: number; arc?: [number, number, number, number, number, boolean] }
interface Scene {
  art: SpriteDraw[];
  masteries: SpriteDraw[];
  ring: SpriteDraw[];
  edges: [EdgeDraw[], EdgeDraw[], EdgeDraw[]];
  nodes: NodeDraw[];
}

export default function PassiveTreeCanvas({ selectedIds, onSelectElement, className, ascendancy, hint }: PassiveTreeCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [tree, setTree] = useState<TreeData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hovered, setHovered] = useState<{ node: TNode; x: number; y: number } | null>(null);
  const cam = useRef({ x: 0, y: 0, scale: 0.02 });
  const drag = useRef({ active: false, lastX: 0, lastY: 0, moved: false });
  const frame = useRef(0);
  const overview = useRef<{ canvas: HTMLCanvasElement | null; dirty: boolean; builtAt: number }>({ canvas: null, dirty: true, builtAt: 0 });

  useEffect(() => {
    let live = true;
    preloadPassiveTree();
    loadTree().then(t => live && setTree(t)).catch(e => live && setError(String(e)));
    return () => { live = false; };
  }, []);

  const selected = useMemo(() => new Set(selectedIds), [selectedIds]);

  const index = useMemo(() => {
    const byId = new Map<string, TNode>();
    const adj = new Map<string, string[]>();
    if (!tree) return { byId, adj };
    for (const n of tree.nodes) byId.set(n.id, n);
    for (const [a, b] of tree.edges) {
      (adj.get(a) ?? adj.set(a, []).get(a)!).push(b);
      (adj.get(b) ?? adj.set(b, []).get(b)!).push(a);
    }
    return { byId, adj };
  }, [tree]);
  // Which class / ascendancy the build uses: from allocated ascendancy nodes, else from props.
  const active = useMemo(() => {
    if (!tree) return { cls: null as TreeData["classes"][number] | null, asc: null as string | null, start: null as TNode | null };
    let ascId: string | null = null;
    for (const id of selectedIds) {
      const a = index.byId.get(id)?.a;
      if (a) { ascId = a; break; }
    }
    if (!ascId && ascendancy) {
      for (const c of tree.classes) for (const a of c.ascendancies)
        if (a.name.toLowerCase() === ascendancy.toLowerCase()) ascId = a.id;
    }
    const text = (hint ?? "").toLowerCase();
    if (!ascId && text) {
      const all = tree.classes.flatMap(c => c.ascendancies).sort((a, b) => b.name.length - a.name.length);
      ascId = all.find(a => text.includes(a.name.toLowerCase()))?.id ?? null;
    }
    let cls = ascId ? tree.classes.find(c => c.ascendancies.some(a => a.id === ascId)) ?? null : null;
    const byName = (s?: string) => s ? tree.classes.find(c => c.name.toLowerCase() === s.toLowerCase()) ?? null : null;
    if (!cls) cls = byName(className) ?? tree.classes.find(c => text.includes(c.name.toLowerCase())) ?? null;
    // Builds often leave the start node out: take the start next to an allocated node, else the closest one.
    const starts = tree.nodes.filter(n => n.k === "start");
    let start = starts.find(s => selected.has(s.id) || (index.adj.get(s.id) ?? []).some(id => selected.has(id)));
    if (!start && selected.size) {
      let best = Infinity;
      for (const s of starts) for (const id of selected) {
        const n = index.byId.get(id);
        if (!n || n.a) continue;
        const d = (n.x - s.x) ** 2 + (n.y - s.y) ** 2;
        if (d < best) { best = d; start = s; }
      }
    }
    if (!start && cls) start = starts.find(s => s.cls?.includes(cls!.name));
    if (!cls && start?.cls) cls = byName(start.cls[start.cls.length - 1]);
    return { cls, asc: ascId, start: start ?? null };
  }, [tree, index, selected, selectedIds, className, ascendancy, hint]);

  const canAllocate = useMemo(() => {
    const out = new Set<string>();
    for (const id of selected) for (const nb of index.adj.get(id) ?? []) if (!selected.has(nb)) out.add(nb);
    return out;
  }, [selected, index]);

  const litGroups = useMemo(() => {
    const out = new Set<number>();
    for (const id of selected) { const n = index.byId.get(id); if (n) out.add(n.g); }
    return out;
  }, [selected, index]);

  const visible = useCallback((n: TNode) => !n.lock || n.lock === active.asc || selected.has(n.id), [active.asc, selected]);

  const scene = useMemo<Scene | null>(() => {
    if (!tree) return null;
    const sp = (key: string | null | undefined) => (key ? tree.sprites[key] ?? null : null);
    const art: SpriteDraw[] = [];
    const clsArt = sp(active.cls?.art);
    if (clsArt) art.push({ sp: clsArt, x: 0, y: 0, alpha: 0.9, size: 2860 });
    for (const c of tree.classes) for (const a of c.ascendancies) {
      const s = sp(a.art);
      if (s && a.x != null && a.y != null) art.push({ sp: s, x: a.x, y: a.y, alpha: a.id === active.asc ? 0.95 : 0.4 });
    }

    const lit = new Set<number>();
    for (const id of selected) { const n = index.byId.get(id); if (n) lit.add(n.g); }
    const can = new Set<string>();
    for (const id of selected) for (const nb of index.adj.get(id) ?? []) if (!selected.has(nb)) can.add(nb);

    const masteries: SpriteDraw[] = [];
    const nodes: NodeDraw[] = [];
    for (const n of tree.nodes) {
      if (!visible(n)) continue;
      if (n.k === "mastery") {
        const on = lit.has(n.g);
        const s = n.fx ? sp(`masteryEffect${on ? "Active" : "Inactive"}:${n.fx}`) : null;
        if (s) masteries.push({ sp: s, x: n.x, y: n.y, alpha: on ? 1 : 0.55 });
        continue;
      }
      if (n.k === "start") continue;
      const on = selected.has(n.id);
      const near = !on && can.has(n.id);
      const st3 = on ? "Allocated" : near ? "CanAllocate" : "Unallocated";
      let frameKey: string;
      let iconKind = "normal";
      if (n.k === "ascStart") frameKey = "frame:AscendancyStartNode";
      else if (n.k === "jewel") frameKey = `frame:JewelFrame${st3}`;
      else if (n.k === "keystone") { frameKey = `frame:KeystoneFrame${st3}`; iconKind = "keystone"; }
      else if (n.k === "notable") {
        iconKind = "notable";
        frameKey = n.a ? `frame:AscendancyFrame${n.mc ? "Multichoice" : "Notable"}${st3}`
          : n.lock ? `frame:OracleFrameNotable${st3}`
          : n.b ? `frame:BlightedNotableFrame${st3}`
          : `frame:NotableFrame${st3}`;
      } else {
        frameKey = n.a ? `frame:AscendancyFrame${n.mc ? "Multichoice" : "Normal"}${st3}`
          : n.lock ? `frame:OracleFrame${st3}`
          : on ? "frame:PSSkillFrameActive" : near ? "frame:PSSkillFrameHighlighted" : "frame:PSSkillFrame";
      }
      let icon: Sprite | null = null;
      if (n.i && n.k !== "jewel" && n.k !== "ascStart") {
        const st = on ? "Active" : "Inactive";
        icon = sp(`${iconKind}${st}:${n.i}`);
        for (const alt of ["notable", "normal", "keystone"]) icon ??= sp(`${alt}${st}:${n.i}`);
      }
      const fr = sp(frameKey);
      const half = fr ? Math.max(fr[3], fr[4]) / tree.sheets[fr[0]].scale / 2 : 50;
      nodes.push({ x: n.x, y: n.y, half, icon, frame: fr, dot: on ? DOT.on : near ? DOT.can : DOT.off });
    }

    const ring: SpriteDraw[] = [];
    const main = sp("startNode:MainCircle");
    if (main) ring.push({ sp: main, x: 0, y: 0, alpha: 1 });
    const mark = sp("startNode:MainCircleActive");
    if (mark && active.start) ring.push({ sp: mark, x: 0, y: 0, alpha: 1, rot: Math.atan2(active.start.y, active.start.x) + Math.PI / 2 });

    const edges: Scene["edges"] = [[], [], []];
    for (const e of tree.edges) {
      const a = index.byId.get(e[0]), b = index.byId.get(e[1]);
      if (!a || !b || !visible(a) || !visible(b)) continue;
      const state = (selected.has(a.id) ? 1 : 0) + (selected.has(b.id) ? 1 : 0);
      const d: EdgeDraw = {
        x0: Math.min(a.x, b.x), y0: Math.min(a.y, b.y), x1: Math.max(a.x, b.x), y1: Math.max(a.y, b.y),
        ax: a.x, ay: a.y, bx: b.x, by: b.y,
      };
      if (e.length === 5) {
        const [, , ox, oy, r] = e;
        const a0 = Math.atan2(a.y - oy, a.x - ox);
        let delta = Math.atan2(b.y - oy, b.x - ox) - a0;
        while (delta > Math.PI) delta -= 2 * Math.PI;
        while (delta < -Math.PI) delta += 2 * Math.PI;
        d.arc = [ox, oy, r, a0, a0 + delta, delta < 0];
        // The arc stays within the chord's box grown by its sagitta.
        const sag = r * (1 - Math.cos(delta / 2));
        d.x0 -= sag; d.y0 -= sag; d.x1 += sag; d.y1 += sag;
      }
      edges[state].push(d);
    }
    return { art, masteries, ring, edges, nodes };
  }, [tree, index, selected, active, visible]);

  /** Draws the scene in world units; ctx already carries the world-to-device transform. */
  const paint = useCallback((ctx: CanvasRenderingContext2D, px: number, vx0: number, vy0: number, vx1: number, vy1: number, missing: { n: number }) => {
    if (!tree || !scene) return;
    /** Bitmap and sheet-to-bitmap factor for a sprite drawn w world units wide; null while loading. */
    const sheetOf = (s: Sprite, w: number) => {
      const file = tree.sheets[s[0]].file;
      const got = bitmapFor(file, s[3], w * px);
      if (!got) { loadSheet(file, dimsOf(tree, file)); missing.n++; }
      return got;
    };
    const put = (got: [Bitmap, number], s: Sprite, x: number, y: number, w: number, h: number) =>
      ctx.drawImage(got[0], s[1] * got[1], s[2] * got[1], s[3] * got[1], s[4] * got[1], x, y, w, h);
    const inView = (x: number, y: number, r: number) => x + r > vx0 && x - r < vx1 && y + r > vy0 && y - r < vy1;
    const blit = (d: SpriteDraw) => {
      const sc = tree.sheets[d.sp[0]].scale;
      const w = d.size ?? d.sp[3] / sc, h = d.size ? d.size * d.sp[4] / d.sp[3] : d.sp[4] / sc;
      if (!inView(d.x, d.y, Math.max(w, h) / 2)) return;
      const got = sheetOf(d.sp, w);
      if (!got) return;
      ctx.globalAlpha = d.alpha;
      if (d.rot) {
        ctx.save();
        ctx.translate(d.x, d.y);
        ctx.rotate(d.rot);
        put(got, d.sp, -w / 2, -h / 2, w, h);
        ctx.restore();
      } else {
        put(got, d.sp, d.x - w / 2, d.y - h / 2, w, h);
      }
    };

    for (const d of scene.art) blit(d);
    if (488 * px >= 6) for (const d of scene.masteries) blit(d);
    for (const d of scene.ring) blit(d);
    ctx.globalAlpha = 1;

    // Connections: normal, then partially allocated, then allocated on top.
    ctx.lineCap = "round";
    const widths = [11, 13, 16];
    const colors = [LINE.normal, LINE.partial, LINE.active];
    for (let st = 0; st < 3; st++) {
      ctx.beginPath();
      for (const e of scene.edges[st]) {
        if (e.x1 < vx0 || e.x0 > vx1 || e.y1 < vy0 || e.y0 > vy1) continue;
        ctx.moveTo(e.ax, e.ay);
        if (e.arc) ctx.arc(e.arc[0], e.arc[1], e.arc[2], e.arc[3], e.arc[4], e.arc[5]);
        else ctx.lineTo(e.bx, e.by);
      }
      ctx.strokeStyle = colors[st];
      ctx.lineWidth = Math.max(1 / px, widths[st]);
      ctx.stroke();
    }

    // Nodes: sprites when big enough on screen, otherwise one batched dot path per colour.
    const dots = new Map<string, Path2D>();
    const dotR = (half: number) => Math.max(half * 0.55, 1.1 / px);
    for (const n of scene.nodes) {
      if (!inView(n.x, n.y, n.half)) continue;
      const big = n.half * 2 * px >= 7;
      const fsc = n.frame ? tree.sheets[n.frame[0]].scale : 1;
      const fb = big && n.frame ? sheetOf(n.frame, n.frame[3] / fsc) : null;
      if (!fb || !n.frame) {
        const r = dotR(n.half);
        let p = dots.get(n.dot);
        if (!p) dots.set(n.dot, (p = new Path2D()));
        p.rect(n.x - r, n.y - r, r * 2, r * 2);
        continue;
      }
      if (n.icon && n.half * 2 * px >= 12) {
        const sc = tree.sheets[n.icon[0]].scale, w = n.icon[3] / sc, h = n.icon[4] / sc;
        const ib = sheetOf(n.icon, w);
        if (ib) put(ib, n.icon, n.x - w / 2, n.y - h / 2, w, h);
      }
      const f = n.frame, w = f[3] / fsc, h = f[4] / fsc;
      put(fb, f, n.x - w / 2, n.y - h / 2, w, h);
    }
    for (const [color, p] of dots) { ctx.fillStyle = color; ctx.fill(p); }
  }, [tree, scene]);

  const draw = useCallback(() => {
    frame.current = 0;
    const canvas = canvasRef.current;
    if (!canvas || !tree || !scene) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const dpr = window.devicePixelRatio || 1;
    const W = canvas.clientWidth, H = canvas.clientHeight;
    if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingQuality = "high";

    const { x: cx, y: cy, scale } = cam.current;
    const px = scale * dpr;
    const redraw = () => { if (!frame.current) frame.current = requestAnimationFrame(draw); };

    if (px <= OVERVIEW_SCALE) {
      // Zoomed out: draw the whole tree once into a bitmap, then just scale and move it.
      const ov = overview.current;
      const [bx0, by0, bx1, by1] = tree.bounds;
      const ox0 = bx0 - OVERVIEW_MARGIN, oy0 = by0 - OVERVIEW_MARGIN, ox1 = bx1 + OVERVIEW_MARGIN, oy1 = by1 + OVERVIEW_MARGIN;
      const now = performance.now();
      if (!ov.canvas || (ov.dirty && now - ov.builtAt > 150)) {
        const oc = ov.canvas ?? document.createElement("canvas");
        oc.width = Math.ceil((ox1 - ox0) * OVERVIEW_SCALE);
        oc.height = Math.ceil((oy1 - oy0) * OVERVIEW_SCALE);
        const octx = oc.getContext("2d");
        if (octx) {
          octx.setTransform(OVERVIEW_SCALE, 0, 0, OVERVIEW_SCALE, -ox0 * OVERVIEW_SCALE, -oy0 * OVERVIEW_SCALE);
          const missing = { n: 0 };
          paint(octx, OVERVIEW_SCALE, ox0, oy0, ox1, oy1, missing);
          ov.canvas = oc;
          ov.dirty = missing.n > 0;
          ov.builtAt = now;
        }
      } else if (ov.dirty) {
        setTimeout(redraw, 160);
      }
      if (ov.canvas) {
        const k = px / OVERVIEW_SCALE;
        ctx.drawImage(ov.canvas, (ox0 - cx) * px + canvas.width / 2, (oy0 - cy) * px + canvas.height / 2, ov.canvas.width * k, ov.canvas.height * k);
      }
      return;
    }

    ctx.setTransform(px, 0, 0, px, canvas.width / 2 - cx * px, canvas.height / 2 - cy * px);
    const hw = W / 2 / scale, hh = H / 2 / scale;
    paint(ctx, px, cx - hw, cy - hh, cx + hw, cy + hh, { n: 0 });
  }, [tree, scene, paint]);

  const requestDraw = useCallback(() => {
    if (!frame.current) frame.current = requestAnimationFrame(draw);
  }, [draw]);

  // New allocation or data: the cached overview is stale.
  useEffect(() => { overview.current.dirty = true; overview.current.builtAt = 0; }, [scene]);

  // Repaint as sprite sheets finish decoding.
  useEffect(() => {
    const onSheet = () => { overview.current.dirty = true; requestDraw(); };
    sheetListeners.add(onSheet);
    return () => { sheetListeners.delete(onSheet); };
  }, [requestDraw]);

  const fit = useCallback((ids?: string[]) => {
    const canvas = canvasRef.current;
    if (!tree || !canvas) return;
    let [x0, y0, x1, y1] = tree.bounds;
    const pts = (ids ?? []).map(id => index.byId.get(id)).filter((n): n is TNode => !!n && !n.a);
    if (pts.length) {
      x0 = Math.min(...pts.map(p => p.x)); x1 = Math.max(...pts.map(p => p.x));
      y0 = Math.min(...pts.map(p => p.y)); y1 = Math.max(...pts.map(p => p.y));
    }
    const pad = pts.length ? 1600 : 600;
    const scale = Math.min(canvas.clientWidth / (x1 - x0 + pad * 2), canvas.clientHeight / (y1 - y0 + pad * 2));
    cam.current = { x: (x0 + x1) / 2, y: (y0 + y1) / 2, scale: Math.min(0.12, Math.max(MIN_SCALE, scale)) };
    requestDraw();
  }, [tree, index, requestDraw]);

  useEffect(() => { if (tree) fit(selectedIds); }, [tree, selectedIds, fit]);
  useEffect(() => { requestDraw(); }, [requestDraw]);
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => requestDraw());
    ro.observe(el);
    return () => { ro.disconnect(); if (frame.current) cancelAnimationFrame(frame.current); frame.current = 0; };
  }, [requestDraw]);

  // Wheel zoom around the cursor (non-passive listener so the page does not scroll).
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left - rect.width / 2, my = e.clientY - rect.top - rect.height / 2;
      const c = cam.current;
      const wx = c.x + mx / c.scale, wy = c.y + my / c.scale;
      const next = Math.min(MAX_SCALE, Math.max(MIN_SCALE, c.scale * Math.exp(-e.deltaY * 0.0015)));
      cam.current = { x: wx - mx / next, y: wy - my / next, scale: next };
      requestDraw();
    };
    canvas.addEventListener("wheel", onWheel, { passive: false });
    return () => canvas.removeEventListener("wheel", onWheel);
  }, [requestDraw]);

  const hit = (clientX: number, clientY: number): TNode | null => {
    const canvas = canvasRef.current;
    if (!canvas || !tree) return null;
    const rect = canvas.getBoundingClientRect();
    const c = cam.current;
    const wx = c.x + (clientX - rect.left - rect.width / 2) / c.scale;
    const wy = c.y + (clientY - rect.top - rect.height / 2) / c.scale;
    let best: TNode | null = null, bestD = Infinity;
    for (const n of tree.nodes) {
      const r = HIT_RADIUS[n.k];
      if (!r || !visible(n)) continue;
      const reach = Math.max(r, 7 / c.scale);
      const d = (n.x - wx) ** 2 + (n.y - wy) ** 2;
      if (d < reach * reach && d < bestD) { bestD = d; best = n; }
    }
    return best;
  };

  const zoomBy = (f: number) => {
    cam.current.scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, cam.current.scale * f));
    requestDraw();
  };

  const kindOf = (n: TNode) => (n.a && n.k !== "ascStart" ? `Ascendancy ${KIND_LABEL[n.k]}` : KIND_LABEL[n.k]);
  const ascName = (id?: string) => tree?.classes.flatMap(c => c.ascendancies).find(a => a.id === id)?.name;

  return (
    <div ref={containerRef} className="relative h-[max(420px,calc(100vh-296px))] w-full overflow-hidden rounded-xl bg-black">
      {!tree && !error && (
        <div className="absolute inset-0 z-10 flex items-center justify-center gap-2 text-xs text-neutral-300">
          <Loader2 className="h-5 w-5 animate-spin" /> Loading passive tree…
        </div>
      )}
      {error && (
        <div className="absolute inset-0 z-10 flex items-center justify-center p-6 text-center text-sm text-neutral-400">
          Passive tree data is missing. Run <code className="mx-1 text-neutral-200">uv run python scripts/import_official_tree.py</code> in backend/.
        </div>
      )}

      <div className="absolute left-3 top-3 z-10 flex flex-col gap-1">
        {[
          { t: "Zoom in", I: Plus, f: () => zoomBy(1.35) },
          { t: "Zoom out", I: Minus, f: () => zoomBy(0.74) },
          { t: "Center on build", I: Crosshair, f: () => fit(selectedIds) },
          { t: "Show whole tree", I: Fit, f: () => fit() },
        ].map(({ t, I, f }) => (
          <button key={t} type="button" onClick={f} title={t} aria-label={t}
            className="tree-ctl flex h-8 w-8 items-center justify-center rounded-md text-neutral-300">
            <I size={16} />
          </button>
        ))}
      </div>

      <div className="pointer-events-none absolute right-3 top-3 z-10 rounded-md bg-black/70 px-2.5 py-1 text-[11px] text-neutral-400">
        {selectedIds.length ? <><span className="text-neutral-100">{selectedIds.length}</span> allocated · click a node to ask</> : "Scroll to zoom · drag to pan · click a node to ask"}
      </div>

      <canvas
        ref={canvasRef}
        onMouseDown={e => { drag.current = { active: true, lastX: e.clientX, lastY: e.clientY, moved: false }; }}
        onMouseMove={e => {
          const d = drag.current;
          if (d.active) {
            const dx = e.clientX - d.lastX, dy = e.clientY - d.lastY;
            if (Math.abs(dx) + Math.abs(dy) > 2) d.moved = true;
            cam.current.x -= dx / cam.current.scale;
            cam.current.y -= dy / cam.current.scale;
            d.lastX = e.clientX; d.lastY = e.clientY;
            if (hovered) setHovered(null);
            requestDraw();
            return;
          }
          const n = hit(e.clientX, e.clientY);
          const rect = canvasRef.current!.getBoundingClientRect();
          if (n) setHovered({ node: n, x: e.clientX - rect.left, y: e.clientY - rect.top });
          else if (hovered) setHovered(null);
        }}
        onMouseUp={e => {
          const moved = drag.current.moved;
          drag.current.active = false;
          if (moved) return;
          const n = hit(e.clientX, e.clientY);
          if (n?.n) onSelectElement({
            kind: "passive",
            name: n.n,
            subtitle: kindOf(n),
            data: { id: n.id, name: n.n, type: n.k, stats: n.s ?? [], ascendancy: ascName(n.a) },
          });
        }}
        onMouseLeave={() => { drag.current.active = false; setHovered(null); }}
        className={`h-full w-full ${hovered ? "cursor-pointer" : "cursor-grab active:cursor-grabbing"}`}
      />

      {hovered && (() => {
        const n = hovered.node;
        const wide = containerRef.current?.clientWidth ?? 600;
        const tall = containerRef.current?.clientHeight ?? 500;
        const tone = n.k === "keystone" ? "#e9cf8f" : n.k === "notable" ? "#e4d3a8" : "#f2f2f2";
        return (
          <div className="pointer-events-none absolute z-20 w-72 rounded-lg bg-[#0b0b0b]/95 px-3.5 py-3"
            style={{ left: Math.min(hovered.x + 16, wide - 300), top: Math.min(hovered.y + 12, tall - 160) }}>
            <p className="text-[10px] uppercase tracking-[0.18em] text-neutral-500">
              {kindOf(n)}{n.a ? ` · ${ascName(n.a) ?? ""}` : ""}{selected.has(n.id) ? " · Allocated" : ""}
            </p>
            <p className="font-display text-base font-semibold" style={{ color: tone }}>{n.n}</p>
            {!!n.s?.length && (
              <ul className="mt-1.5 space-y-1 text-[12.5px] leading-snug text-neutral-300">
                {n.s.flatMap(s => s.split("\n")).map((s, i) => <li key={i}>{s}</li>)}
              </ul>
            )}
            {!!n.f?.length && <p className="mt-2 text-[11px] italic text-neutral-500">{n.f.join(" ")}</p>}
          </div>
        );
      })()}
    </div>
  );
}
