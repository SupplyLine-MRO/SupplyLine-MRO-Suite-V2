// Global supply network map — warehouses, MRO shops, deployment points,
// shipments moving along routes. Clean MRO-blue aesthetic.

const { useState: useBgState, useEffect: useBgEffect } = React;

function useTick() {
  const [t, setT] = useBgState(0);
  useBgEffect(() => {
    let raf;
    const loop = () => { setT(performance.now() / 1000); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);
  return t;
}

// Tweaks:
//   routes: 'live' | 'dense' | 'minimal'   -- how many routes/shipments
//   style:  'atlas' | 'dotmap' | 'wireframe'-- background map treatment
function Background({ theme, routes = 'live', style = 'atlas' }) {
  const t = useTick();
  const density = routes === 'dense' ? 1.4 : routes === 'minimal' ? 0.5 : 1;

  return (
    <svg width="100%" height="100%" viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice"
      style={{ position: 'absolute', inset: 0 }}>
      <defs>
        <pattern id="dots" width="28" height="28" patternUnits="userSpaceOnUse">
          <circle cx="1" cy="1" r="1" fill={theme.lineStrong} opacity="0.45"/>
        </pattern>
        <pattern id="grid" width="120" height="120" patternUnits="userSpaceOnUse">
          <path d="M 120 0 L 0 0 0 120" fill="none" stroke={theme.line} strokeWidth="1"/>
        </pattern>
        <radialGradient id="vignette" cx="50%" cy="50%" r="70%">
          <stop offset="0%" stopColor={theme.bg0} stopOpacity="0"/>
          <stop offset="100%" stopColor={theme.bg0} stopOpacity="0.8"/>
        </radialGradient>
      </defs>

      {/* Base */}
      <rect width="1600" height="1000" fill={theme.bg0}/>

      {/* Map style layer */}
      {style === 'atlas' && <AtlasLayer theme={theme}/>}
      {style === 'dotmap' && <DotmapLayer theme={theme}/>}
      {style === 'wireframe' && <WireframeLayer theme={theme}/>}

      {/* Long-arc shipment routes with animated progress */}
      <Routes theme={theme} t={t} density={density}/>

      {/* Facility nodes */}
      <Nodes theme={theme} t={t}/>

      {/* Scanning latitude bars */}
      <ScanLines theme={theme} t={t}/>

      {/* Vignette toward edges for legibility */}
      <rect width="1600" height="1000" fill="url(#vignette)"/>
    </svg>
  );
}

// ────────────────────────────────────────────────────────────────
// NODES — facilities with role labels and pulse
// ────────────────────────────────────────────────────────────────
const NODES = [
  // Warehouses (central distribution)
  { id: 'W1', x: 420, y: 340, role: 'WAREHOUSE', label: 'Phoenix WH', size: 'lg' },
  { id: 'W2', x: 1140, y: 280, role: 'WAREHOUSE', label: 'Leipzig WH', size: 'lg' },
  { id: 'W3', x: 880, y: 640, role: 'WAREHOUSE', label: 'Singapore WH', size: 'lg' },

  // MRO shops (regional)
  { id: 'M1', x: 240, y: 480, role: 'MRO', label: 'LAX MRO', size: 'md' },
  { id: 'M2', x: 620, y: 220, role: 'MRO', label: 'Calgary MRO', size: 'md' },
  { id: 'M3', x: 780, y: 420, role: 'MRO', label: 'Dublin MRO', size: 'md' },
  { id: 'M4', x: 1280, y: 460, role: 'MRO', label: 'Dubai MRO', size: 'md' },
  { id: 'M5', x: 1060, y: 780, role: 'MRO', label: 'Sydney MRO', size: 'md' },
  { id: 'M6', x: 520, y: 700, role: 'MRO', label: 'São Paulo MRO', size: 'md' },

  // Deployment points
  { id: 'D1', x: 160, y: 280, role: 'DEPLOY', label: 'Seattle', size: 'sm' },
  { id: 'D2', x: 360, y: 640, role: 'DEPLOY', label: 'Houston', size: 'sm' },
  { id: 'D3', x: 980, y: 160, role: 'DEPLOY', label: 'Reykjavík', size: 'sm' },
  { id: 'D4', x: 1380, y: 300, role: 'DEPLOY', label: 'Doha', size: 'sm' },
  { id: 'D5', x: 1440, y: 680, role: 'DEPLOY', label: 'Perth', size: 'sm' },
  { id: 'D6', x: 720, y: 820, role: 'DEPLOY', label: 'Lagos', size: 'sm' },
  { id: 'D7', x: 200, y: 780, role: 'DEPLOY', label: 'Lima', size: 'sm' },
  { id: 'D8', x: 1260, y: 620, role: 'DEPLOY', label: 'Bangkok', size: 'sm' },
];

function Nodes({ theme, t }) {
  return (
    <g>
      {NODES.map((n, i) => {
        const pulse = (Math.sin(t * 1.6 + i * 0.9) + 1) / 2;
        return <Node key={n.id} n={n} theme={theme} pulse={pulse}/>;
      })}
    </g>
  );
}

function Node({ n, theme, pulse }) {
  const { x, y, role, label, size } = n;
  const isWH = role === 'WAREHOUSE';
  const isMRO = role === 'MRO';
  const color = isWH ? theme.accentDeep : isMRO ? theme.accent : theme.cyan;
  const r = size === 'lg' ? 10 : size === 'md' ? 7 : 5;

  return (
    <g transform={`translate(${x} ${y})`}>
      {/* pulse ring */}
      {(isWH || isMRO) && (
        <circle r={r + 4 + pulse * 10} fill="none"
          stroke={color} strokeWidth="1" opacity={0.4 - pulse * 0.35}/>
      )}
      {/* glyph */}
      {isWH ? (
        <g>
          <rect x={-r} y={-r} width={r * 2} height={r * 2} fill={color} stroke={theme.surface} strokeWidth="1.4"/>
          <line x1={-r} y1="0" x2={r} y2="0" stroke={theme.surface} strokeWidth="1" opacity="0.8"/>
          <line x1="0" y1={-r} x2="0" y2={r} stroke={theme.surface} strokeWidth="1" opacity="0.8"/>
        </g>
      ) : isMRO ? (
        <g>
          <polygon points={`0,${-r} ${r},0 0,${r} ${-r},0`} fill={color} stroke={theme.surface} strokeWidth="1.4"/>
        </g>
      ) : (
        <circle r={r} fill={color} stroke={theme.surface} strokeWidth="1.2"/>
      )}
      {/* label */}
      <text x={r + 8} y="3"
        fontFamily="JetBrains Mono, monospace"
        fontSize={size === 'lg' ? 11 : size === 'md' ? 10 : 9}
        letterSpacing="0.1em"
        fill={isWH ? theme.textStrong : isMRO ? theme.textStrong : theme.textMuted}
        fontWeight={size === 'sm' ? 400 : 600}>
        {label}
      </text>
      {size !== 'sm' && (
        <text x={r + 8} y="16"
          fontFamily="JetBrains Mono, monospace" fontSize="8"
          letterSpacing="0.2em" fill={theme.textMuted}>
          {role}
        </text>
      )}
    </g>
  );
}

// ────────────────────────────────────────────────────────────────
// ROUTES — curved paths between facilities with crates moving along
// ────────────────────────────────────────────────────────────────
const ROUTES = [
  // Warehouse → MRO (primary distribution)
  { from: 'W1', to: 'M1', dur: 9,  offset: 0.0,  kind: 'main' },
  { from: 'W1', to: 'M6', dur: 11, offset: 0.25, kind: 'main' },
  { from: 'W1', to: 'M2', dur: 10, offset: 0.5,  kind: 'main' },
  { from: 'W2', to: 'M3', dur: 8,  offset: 0.1,  kind: 'main' },
  { from: 'W2', to: 'M4', dur: 10, offset: 0.6,  kind: 'main' },
  { from: 'W2', to: 'M2', dur: 12, offset: 0.35, kind: 'main' },
  { from: 'W3', to: 'M5', dur: 8,  offset: 0.2,  kind: 'main' },
  { from: 'W3', to: 'M4', dur: 11, offset: 0.75, kind: 'main' },

  // MRO → Deployment
  { from: 'M1', to: 'D1', dur: 6,  offset: 0.15, kind: 'local' },
  { from: 'M1', to: 'D7', dur: 7,  offset: 0.55, kind: 'local' },
  { from: 'M2', to: 'D3', dur: 9,  offset: 0.4,  kind: 'local' },
  { from: 'M3', to: 'D3', dur: 6,  offset: 0.85, kind: 'local' },
  { from: 'M4', to: 'D4', dur: 5,  offset: 0.3,  kind: 'local' },
  { from: 'M4', to: 'D8', dur: 7,  offset: 0.7,  kind: 'local' },
  { from: 'M5', to: 'D5', dur: 6,  offset: 0.05, kind: 'local' },
  { from: 'M5', to: 'D8', dur: 8,  offset: 0.45, kind: 'local' },
  { from: 'M6', to: 'D6', dur: 9,  offset: 0.5,  kind: 'local' },
  { from: 'M6', to: 'D2', dur: 7,  offset: 0.2,  kind: 'local' },

  // Warehouse → Warehouse (restock)
  { from: 'W1', to: 'W2', dur: 16, offset: 0.3,  kind: 'trunk' },
  { from: 'W2', to: 'W3', dur: 14, offset: 0.65, kind: 'trunk' },
];

function byId(id) { return NODES.find(n => n.id === id); }

function Routes({ theme, t, density }) {
  // Density = 1 → show all. 0.5 → half. 1.4 → more shipments per route.
  const visible = ROUTES.filter((_, i) => i / ROUTES.length < (density > 1 ? 1 : density));

  return (
    <g>
      {visible.map((r, i) => {
        const a = byId(r.from), b = byId(r.to);
        if (!a || !b) return null;
        const path = curvedPath(a.x, a.y, b.x, b.y);
        const color = r.kind === 'trunk' ? theme.accentDeep
          : r.kind === 'main' ? theme.accent
          : theme.cyan;
        const strokeW = r.kind === 'trunk' ? 1.2 : r.kind === 'main' ? 0.9 : 0.7;
        const shipments = density > 1 ? 2 : 1;
        return (
          <g key={`${r.from}-${r.to}-${i}`}>
            {/* base route — dashed, faint */}
            <path d={path} fill="none" stroke={color} strokeWidth={strokeW}
              strokeDasharray="3 5" opacity="0.35"/>
            {/* shipments moving along */}
            {Array.from({ length: shipments }).map((_, s) => {
              const phase = ((t / r.dur) + r.offset + s / shipments) % 1;
              return <Shipment key={s} path={path} phase={phase} color={color} theme={theme}/>;
            })}
          </g>
        );
      })}
    </g>
  );
}

function curvedPath(x1, y1, x2, y2) {
  const dx = x2 - x1, dy = y2 - y1;
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  // Curve perpendicular to the segment, amount proportional to length
  const len = Math.hypot(dx, dy);
  const nx = -dy / len, ny = dx / len;
  const bow = Math.min(90, len * 0.18);
  const cx = mx + nx * bow;
  const cy = my + ny * bow;
  return `M ${x1} ${y1} Q ${cx} ${cy} ${x2} ${y2}`;
}

// Sample a quadratic bezier at t ∈ [0,1]
function bezierPoint(x1, y1, cx, cy, x2, y2, t) {
  const mt = 1 - t;
  const x = mt * mt * x1 + 2 * mt * t * cx + t * t * x2;
  const y = mt * mt * y1 + 2 * mt * t * cy + t * t * y2;
  return [x, y];
}

function Shipment({ path, phase, color, theme }) {
  // Re-parse path to get points (we constructed it, so just regenerate with same math).
  // Simpler: use a ref + pathLength -- but getPointAtLength on SVG <path> without DOM ref is tricky.
  // So we embed a <path> with pathLength and animate via visible symbol using getPointAtLength through stroke-dashoffset trick:
  // Instead, use an <animateMotion> disguise via a repeating animated dash that emits a bright head.
  // For true head-following, we extract the Q control from `path`.
  const m = path.match(/M\s+([\d.]+)\s+([\d.]+)\s+Q\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)/);
  if (!m) return null;
  const [, x1, y1, cx, cy, x2, y2] = m.map(Number);
  const [px, py] = bezierPoint(x1, y1, cx, cy, x2, y2, phase);
  // crate head + trailing brighter segment
  return (
    <g>
      {/* trailing glow */}
      <circle cx={px} cy={py} r="6" fill={color} opacity="0.18"/>
      {/* crate glyph */}
      <rect x={px - 3} y={py - 3} width="6" height="6" fill={color} stroke={theme.surface} strokeWidth="0.8"/>
    </g>
  );
}

// ────────────────────────────────────────────────────────────────
// SCAN LINES — subtle horizontal latitude bars traveling
// ────────────────────────────────────────────────────────────────
function ScanLines({ theme, t }) {
  const lines = [];
  for (let i = 0; i < 3; i++) {
    const y = ((t * 40 + i * 333) % 1100) - 50;
    lines.push(
      <line key={i} x1="0" y1={y} x2="1600" y2={y}
        stroke={theme.accent} strokeWidth="0.8" opacity="0.08"/>
    );
  }
  return <g>{lines}</g>;
}

// ────────────────────────────────────────────────────────────────
// MAP STYLES
// ────────────────────────────────────────────────────────────────
// Atlas — stylized land silhouettes (rough abstract shapes)
function AtlasLayer({ theme }) {
  // Abstracted continental blobs. Not geographic — suggestive.
  const landFill = theme.mist;
  const landStroke = theme.sky;
  return (
    <g opacity="0.75">
      <rect width="1600" height="1000" fill="url(#grid)" opacity="0.6"/>
      {/* Americas */}
      <path d={`
        M 100 160 Q 260 120 340 220 Q 430 310 420 420 Q 340 540 320 660
        Q 370 760 300 860 Q 200 900 180 780 Q 140 640 160 520
        Q 100 400 80 300 Q 80 220 100 160 Z
      `} fill={landFill} stroke={landStroke} strokeWidth="1"/>
      {/* Europe/Africa */}
      <path d={`
        M 620 160 Q 780 120 900 180 Q 960 280 920 380
        Q 860 500 820 620 Q 780 760 720 860 Q 620 840 620 720
        Q 580 600 600 480 Q 580 340 600 240 Q 600 200 620 160 Z
      `} fill={landFill} stroke={landStroke} strokeWidth="1"/>
      {/* Asia/Oceania */}
      <path d={`
        M 1020 140 Q 1240 120 1420 200 Q 1520 260 1520 380
        Q 1500 500 1420 560 Q 1320 600 1240 560 Q 1180 620 1140 560
        Q 1060 500 1040 400 Q 1000 300 1020 140 Z
      `} fill={landFill} stroke={landStroke} strokeWidth="1"/>
      {/* Australia blob */}
      <path d="M 1100 740 Q 1240 720 1340 760 Q 1380 820 1300 860 Q 1200 880 1120 840 Q 1060 800 1100 740 Z"
        fill={landFill} stroke={landStroke} strokeWidth="1"/>
    </g>
  );
}

// Dotmap — big world of dots
function DotmapLayer({ theme }) {
  // Precomputed dot field — denser where land would be.
  const dots = [];
  for (let x = 40; x < 1600; x += 18) {
    for (let y = 60; y < 960; y += 18) {
      // Use the atlas silhouettes to decide whether to draw a dot.
      if (inLand(x, y)) {
        const jitter = ((x * 31 + y * 17) % 5) - 2;
        dots.push(<circle key={`${x}-${y}`} cx={x + jitter} cy={y} r="1.6" fill={theme.sky} opacity="0.7"/>);
      }
    }
  }
  return <g opacity="0.9">{dots}</g>;
}

// Wireframe — lat/long grid + arc outlines only
function WireframeLayer({ theme }) {
  const lats = [];
  for (let y = 80; y <= 960; y += 60) {
    lats.push(<line key={`y${y}`} x1="0" y1={y} x2="1600" y2={y} stroke={theme.line} strokeWidth="0.8"/>);
  }
  const lngs = [];
  for (let x = 80; x <= 1600; x += 80) {
    lngs.push(<line key={`x${x}`} x1={x} y1="0" x2={x} y2="1000" stroke={theme.line} strokeWidth="0.8"/>);
  }
  return (
    <g opacity="0.8">
      {lats}{lngs}
      {/* Curved "equator" highlight */}
      <path d="M 0 520 Q 800 500 1600 520" fill="none" stroke={theme.accent} strokeWidth="1" opacity="0.4" strokeDasharray="6 6"/>
    </g>
  );
}

// Rough land hit-test for the dotmap (same shapes as atlas)
function inLand(x, y) {
  // Americas ellipse-ish
  if (insideEllipse(x, y, 240, 500, 200, 340)) return true;
  // Europe/Africa
  if (insideEllipse(x, y, 760, 500, 180, 360)) return true;
  // Asia
  if (insideEllipse(x, y, 1280, 360, 260, 240)) return true;
  // Oceania
  if (insideEllipse(x, y, 1220, 800, 160, 80)) return true;
  return false;
}
function insideEllipse(x, y, cx, cy, rx, ry) {
  const dx = (x - cx) / rx, dy = (y - cy) / ry;
  return dx * dx + dy * dy <= 1;
}

Object.assign(window, { Background });
