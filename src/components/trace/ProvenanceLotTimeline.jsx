import { useState } from 'react';

const ORIGIN_COLORS = [
  { name: 'AC-7F3K92', hex: '#38BDF8', label: 'Origin 1 (Sky)' },
  { name: 'AC-1A4C08', hex: '#A3E635', label: 'Origin 2 (Lime)' },
  { name: 'AC-2K5N30', hex: '#F472B6', label: 'Origin 3 (Pink)' },
  { name: 'AC-3E7Q44', hex: '#2DD4BF', label: 'Origin 4 (Teal)' },
];

const TIME_TICKS = [
  { label: '09:12', pct: 0 },
  { label: '09:16', pct: 14.3 },
  { label: '09:20', pct: 28.6 },
  { label: '09:24', pct: 42.9 },
  { label: '09:28', pct: 57.1 },
  { label: '09:32', pct: 71.4 },
  { label: '09:36', pct: 85.7 },
  { label: '09:40', pct: 100 },
];

const LOTS = [
  {
    id: 'lot-origin',
    lane: 'AC-7F3K92',
    x: 168,
    y: 44,
    w: 96,
    h: 34,
    amount: '₹6.40L',
    color: '#38BDF8',
    fifoOrder: 1,
    lifoOrder: 3,
    retained: false,
    hopKey: 'hop1',
    label: 'AC-7F3K92 lot ₹6.40L',
  },
  {
    id: 'lot-mid1-fwd',
    lane: 'AC-4B8M19',
    x: 264,
    y: 108,
    w: 96,
    h: 34,
    amount: '₹6.15L',
    color: '#38BDF8',
    fifoOrder: 1,
    lifoOrder: 3,
    retained: false,
    hopKey: 'hop2',
    label: 'AC-4B8M19 forwarded ₹6.15L (4m hold)',
  },
  {
    id: 'lot-mid1-ret',
    lane: 'AC-4B8M19',
    x: 368,
    y: 108,
    w: 92,
    h: 34,
    amount: '₹0.25L',
    color: '#38BDF8',
    fifoOrder: 2,
    lifoOrder: 2,
    retained: true,
    hopKey: 'hop2',
    label: 'AC-4B8M19 retained ₹0.25L',
  },
  {
    id: 'lot-mid2-cycle',
    lane: 'AC-9D2P61',
    x: 360,
    y: 172,
    w: 96,
    h: 34,
    amount: '₹3.05L',
    color: '#38BDF8',
    fifoOrder: 1,
    lifoOrder: 2,
    retained: false,
    hopKey: 'hop3',
    label: 'AC-9D2P61 to cycle ₹3.05L',
  },
  {
    id: 'lot-mid2-sink',
    lane: 'AC-9D2P61',
    x: 464,
    y: 172,
    w: 96,
    h: 34,
    amount: '₹3.10L',
    color: '#38BDF8',
    fifoOrder: 2,
    lifoOrder: 1,
    retained: false,
    hopKey: 'hop3',
    label: 'AC-9D2P61 to EXT-99 ₹3.10L',
  },
  {
    id: 'lot-split-cycle',
    lane: 'AC-8M4T12',
    x: 492,
    y: 236,
    w: 112,
    h: 34,
    amount: '₹3.05L',
    color: '#38BDF8',
    fifoOrder: 3,
    lifoOrder: 1,
    retained: false,
    hopKey: 'hop3',
    label: 'AC-8M4T12 cycle member ₹3.05L',
  },
  {
    id: 'lot-split-sink',
    lane: 'EXT-99',
    x: 590,
    y: 300,
    w: 114,
    h: 34,
    amount: '₹3.10L',
    color: '#38BDF8',
    fifoOrder: 3,
    lifoOrder: 1,
    retained: false,
    isSink: true,
    hopKey: 'hop3',
    label: 'EXT-99 possible external sink ₹3.10L',
  },
];

const CONSERVATION_BY_HOP = {
  hop1: {
    title: 'AC-7F3K92 (Origin)',
    text: 'In ₹6.40L = Out ₹6.40L + Retained ₹0.00L, drift 0 paise',
    outPct: 100,
    retPct: 0,
  },
  hop2: {
    title: 'AC-4B8M19 (4m hold)',
    text: 'In ₹6.40L = Out ₹6.15L + Retained ₹0.25L, drift 0 paise',
    outPct: 96,
    retPct: 4,
  },
  hop3: {
    title: 'AC-9D2P61 (Split)',
    text: 'In ₹6.15L = Out ₹3.05L (AC-8M4T12) + Out ₹3.10L (EXT-99), drift 0 paise',
    outPct: 100,
    retPct: 0,
  },
};

export function ProvenanceLotTimeline() {
  const [orderMode, setOrderMode] = useState('FIFO');
  const [hoveredLotId, setHoveredLotId] = useState(null);
  const [selectedLotId, setSelectedLotId] = useState('lot-mid1-fwd');

  const activeLot = LOTS.find((l) => l.id === (hoveredLotId || selectedLotId)) || LOTS[1];
  const conservation = CONSERVATION_BY_HOP[activeLot.hopKey] || CONSERVATION_BY_HOP.hop2;

  return (
    <div className="bg-obsidian border border-hairline rounded-[12px] p-5 flex flex-col gap-4">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <h2 className="font-headline text-headline-md text-ink">Provenance lot timeline</h2>
          <span className="px-2 py-0.5 rounded-[12px] bg-slatepanel border border-hairline font-mono text-mono-sm text-inkmuted">
            Sample data
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <span className="px-2.5 py-1 rounded-[12px] bg-emeralddim border border-emeraldcore text-emeraldtext font-mono text-mono-sm">
            attribution-stable
          </span>
          <div
            className="inline-flex rounded-[12px] border border-hairline bg-slatepanel overflow-hidden"
            role="group"
            aria-label="Attribution order mode"
          >
            {['FIFO', 'LIFO'].map((mode) => (
              <button
                key={mode}
                type="button"
                aria-pressed={orderMode === mode}
                onClick={() => setOrderMode(mode)}
                className={`px-3 py-1 font-mono text-mono-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tealcore ${
                  orderMode === mode ? 'bg-tealdim text-tealtext font-semibold' : 'text-inkmuted hover:text-ink'
                }`}
              >
                {mode}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Origin Color Legend */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 font-mono text-mono-sm text-inkmuted">
        <span className="text-ink">Origin colors:</span>
        {ORIGIN_COLORS.map((c) => (
          <span key={c.name} className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-[4px]" style={{ backgroundColor: c.hex }} />
            <span>{c.label}</span>
          </span>
        ))}
        <span className="inline-flex items-center gap-1.5">
          <span
            className="w-3 h-3 rounded-[4px] border border-[#38BDF8]"
            style={{
              backgroundImage:
                'repeating-linear-gradient(-45deg, rgba(56,189,248,0.45), rgba(56,189,248,0.45) 2px, transparent 2px, transparent 4px)',
            }}
          />
          <span>Retained (hatched)</span>
        </span>
      </div>

      {/* Timeline Lanes SVG */}
      <div className="overflow-x-auto rounded-[12px] border border-hairline bg-slatepanel/50 p-3">
        <svg
          viewBox="0 0 760 375"
          className="w-full min-w-[660px] h-auto"
          role="img"
          aria-label="Provenance lot timeline across four account lanes"
        >
          <defs>
            <marker id="plt-arrow" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
              <path d="M0,0.5 L6.5,3.5 L0,6.5 Z" fill="#38BDF8" />
            </marker>
            <pattern id="plt-hatch-sky" width="8" height="8" patternTransform="rotate(45 0 0)" patternUnits="userSpaceOnUse">
              <rect width="8" height="8" fill="#38BDF8" fillOpacity="0.18" />
              <line x1="0" y1="0" x2="0" y2="8" stroke="#38BDF8" strokeWidth="2.5" strokeOpacity="0.65" />
            </pattern>
            <filter id="plt-glow" x="-20%" y="-20%" width="140%" height="140%">
              <feDropShadow dx="0" dy="0" stdDeviation="3.5" floodColor="#38BDF8" floodOpacity="0.55" />
            </filter>
          </defs>

          {/* X-axis UTC Time Ticks (09:12 to 09:40) */}
          {TIME_TICKS.map((tick) => {
            const xPos = 168 + (tick.pct / 100) * 560;
            return (
              <g key={tick.label}>
                <line x1={xPos} y1={24} x2={xPos} y2={346} stroke="rgb(var(--border-default))" strokeWidth="1" strokeDasharray="3 3" />
                <text x={xPos} y={364} textAnchor="middle" fill="rgb(var(--text-secondary))" fontFamily="JetBrains Mono, monospace" fontSize="12">
                  {tick.label}
                </text>
              </g>
            );
          })}
          <text x="16" y="364" fill="rgb(var(--text-secondary))" fontFamily="JetBrains Mono, monospace" fontSize="12">
            UTC
          </text>

          {/* Horizontal Lane Backgrounds & Labels */}
          {[
            { y: 34, label: 'AC-7F3K92', sub: '(origin)', dashed: false },
            { y: 98, label: 'AC-4B8M19', sub: '(4m hold)', dashed: false },
            { y: 162, label: 'AC-9D2P61', sub: '(split)', dashed: false },
            { y: 226, label: 'AC-8M4T12', sub: '(cycle member)', dashed: false },
            { y: 290, label: 'EXT-99', sub: '(possible sink)', dashed: true },
          ].map((lane) => (
            <g key={lane.label}>
              <rect
                x="156"
                y={lane.y}
                width="588"
                height="54"
                rx="12"
                fill="rgb(var(--bg-base))"
                fillOpacity="0.65"
                stroke="rgb(var(--border-default))"
                strokeWidth="1"
                strokeDasharray={lane.dashed ? '5 4' : undefined}
              />
              <text x="12" y={lane.y + 24} fill="rgb(var(--text-primary))" fontFamily="JetBrains Mono, monospace" fontSize="12" fontWeight="600">
                {lane.label}
              </text>
              <text x="12" y={lane.y + 40} fill="rgb(var(--text-secondary))" fontFamily="JetBrains Mono, monospace" fontSize="12">
                {lane.sub}
              </text>
            </g>
          ))}

          {/* Curved Successor Connectors */}
          <path d="M 264 61 C 280 61, 248 125, 264 125" fill="none" stroke="#38BDF8" strokeWidth="1.5" markerEnd="url(#plt-arrow)" />
          <path d="M 360 125 C 380 125, 342 189, 360 189" fill="none" stroke="#38BDF8" strokeWidth="1.5" markerEnd="url(#plt-arrow)" />
          <path d="M 456 189 C 476 189, 472 253, 492 253" fill="none" stroke="#38BDF8" strokeWidth="1.5" markerEnd="url(#plt-arrow)" />
          <path d="M 560 189 C 580 189, 570 317, 590 317" fill="none" stroke="#38BDF8" strokeWidth="1.5" markerEnd="url(#plt-arrow)" />

          {/* Lot Blocks */}
          {LOTS.map((lot) => {
            const isDimmed = hoveredLotId && hoveredLotId !== lot.id;
            const isSelected = selectedLotId === lot.id;
            const orderNum = orderMode === 'FIFO' ? lot.fifoOrder : lot.lifoOrder;

            return (
              <g
                key={lot.id}
                role="button"
                tabIndex={0}
                aria-label={lot.label}
                onMouseEnter={() => setHoveredLotId(lot.id)}
                onMouseLeave={() => setHoveredLotId(null)}
                onFocus={() => setHoveredLotId(lot.id)}
                onBlur={() => setHoveredLotId(null)}
                onClick={() => setSelectedLotId(lot.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedLotId(lot.id);
                  }
                }}
                style={{ opacity: isDimmed ? 0.3 : 1, transition: 'opacity 150ms ease' }}
                filter={isSelected ? 'url(#plt-glow)' : undefined}
                className="cursor-pointer focus:outline-none"
              >
                <rect
                  x={lot.x}
                  y={lot.y}
                  width={lot.w}
                  height={lot.h}
                  rx="12"
                  fill={lot.retained ? 'url(#plt-hatch-sky)' : lot.color}
                  fillOpacity={lot.retained ? 1 : 0.22}
                  stroke={lot.color}
                  strokeWidth={isSelected ? '1.8' : '1'}
                  strokeDasharray={lot.isSink ? '4 3' : undefined}
                />
                {/* Order Number Badge */}
                <circle cx={lot.x + 15} cy={lot.y + 17} r="9" fill="rgb(var(--bg-surface))" stroke={lot.color} strokeWidth="1" />
                <text
                  x={lot.x + 15}
                  y={lot.y + 21}
                  textAnchor="middle"
                  fill={lot.color}
                  fontFamily="JetBrains Mono, monospace"
                  fontSize="12"
                >
                  {orderNum}
                </text>
                {/* Amount / Retained Label */}
                <text
                  x={lot.x + lot.w / 2 + 10}
                  y={lot.y + 21}
                  textAnchor="middle"
                  fill="rgb(var(--text-primary))"
                  fontFamily="JetBrains Mono, monospace"
                  fontSize="12"
                >
                  {lot.retained ? `${lot.amount} ret` : lot.amount}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Conservation Check Strip */}
      <div className="p-3.5 rounded-[12px] bg-slatepanel border border-hairline flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-1.5 flex-1 min-w-[260px]">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-label text-label-sm text-inkmuted">Conservation check ({conservation.title}):</span>
            <span className="font-mono text-mono-sm text-ink tabular-nums">{conservation.text}</span>
          </div>
          <div className="w-full max-w-md h-2 rounded-full bg-obsidian border border-hairline overflow-hidden flex">
            <div className="h-full bg-[#38BDF8]" style={{ width: `${conservation.outPct}%` }} title="Forwarded Outflow" />
            {conservation.retPct > 0 && (
              <div
                className="h-full bg-[#38BDF8]/40"
                style={{ width: `${conservation.retPct}%` }}
                title="Retained Balance"
              />
            )}
          </div>
        </div>

        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-[12px] bg-emeralddim border border-emeraldcore text-emeraldtext font-mono text-mono-sm">
          <span className="material-symbols-outlined text-body-sm" aria-hidden="true">
            check_circle
          </span>
          <span>0 paise drift</span>
        </span>
      </div>
    </div>
  );
}
