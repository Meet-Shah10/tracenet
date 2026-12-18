import { useEffect, useState } from 'react';
import { useWorkbench } from '../context/WorkbenchContext';
import { PanelCard } from '../components/ui/PanelCard';
import { ProgressBar } from '../components/ui/ProgressBar';
import { ACTIVE_DETECTORS, FIFO_TRACE_ROWS, RUN_META, formatTimestamp } from '../data/pipelineData';

function getSvgNodeProps(label, onSelectNode) {
  return {
    role: 'button',
    tabIndex: 0,
    'aria-label': `Select ${label}`,
    className: 'cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-tealcore',
    onClick: () => onSelectNode(label),
    onKeyDown: (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onSelectNode(label);
      }
    },
  };
}

function BankIcon({ x, y, color }) {
  return (
    <g transform={`translate(${x - 9}, ${y - 9})`} fill="none" stroke={color} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2 7h14L9 2 2 7z" />
      <path d="M4 7v6M7.5 7v6M10.5 7v6M14 7v6" />
      <path d="M2 15h14" />
    </g>
  );
}

function EdgeAmountBadge({ x, y, label, width = 88, borderColor = 'rgb(var(--border-default))', textColor = 'rgb(var(--text-primary))' }) {
  return (
    <g>
      <rect
        x={x - width / 2}
        y={y - 12}
        width={width}
        height="24"
        rx="6"
        fill="rgb(var(--bg-surface))"
        stroke={borderColor}
        strokeWidth="1"
      />
      <text x={x} y={y + 4} textAnchor="middle" fill={textColor} fontFamily="JetBrains Mono, monospace" fontSize="12">
        {label}
      </text>
    </g>
  );
}

function MoneyFlowGraphSvg({ alert, layers, activeHopIdx, onSelectNode }) {
  const isDefaultAlert = alert.id === 'ALT-0419';

  const nodes = isDefaultAlert
    ? {
        origin: 'AC-1A4C08',
        hop1: 'AC-7F3K92',
        hop2: 'AC-4B8M19',
        hop3: 'AC-9D2P61',
        downstream: 'EXT-99',
        linked1: 'AC-2K5N30',
        linked2: 'AC-8M4T12',
        linked3: 'AC-3E7Q44',
        amt1: '₹6,40,000',
        amt2: '₹6,15,000',
        amt3: '₹3,05,000',
        amt4: '₹3,10,000',
        retAmt: '₹2,98,000 returned',
      }
    : {
        origin: 'AC-1A4C08',
        hop1: 'AC-4B8M19',
        hop2: alert.anchorAccount,
        hop3: 'AC-8M4T12',
        downstream: 'EXT-99',
        linked1: 'AC-2K5N30',
        linked2: 'AC-3E7Q44',
        linked3: 'AC-7F3K92',
        amt1: alert.netFlow,
        amt2: '₹4,80,000',
        amt3: '₹3,90,000',
        amt4: '₹3,40,000',
        retAmt: '₹48,000 returned',
      };

  const flowClass = layers.cycleEdges ? 'cycle-edge-flow' : '';

  return (
    <svg
      viewBox="0 0 680 340"
      className="w-full h-auto"
      role="img"
      aria-label={`Money flow network graph for ${alert.id}`}
    >
      <defs>
        <marker id="mf-arr-fifo" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
          <path d="M0,0.5 L6.5,3.5 L0,6.5 Z" fill="rgb(var(--status-success))" />
        </marker>
        <marker id="mf-arr-return" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
          <path d="M0,0.5 L6.5,3.5 L0,6.5 Z" fill="rgb(var(--risk-4))" />
        </marker>
        <marker id="mf-arr-linked" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
          <path d="M0,0.5 L5.5,3 L0,5.5 Z" fill="rgb(var(--text-secondary))" />
        </marker>
      </defs>

      {/* Subtle Linked Transfer Edges (Grey) */}
      {layers.feederCohort && (
        <g opacity={0.75}>
          <path
            d="M 228 214 Q 230 165 224 128"
            fill="none"
            stroke="rgb(var(--text-secondary))"
            strokeWidth="1.4"
            markerEnd="url(#mf-arr-linked)"
          />
          <path
            d="M 382 232 Q 368 205 370 184"
            fill="none"
            stroke="rgb(var(--text-secondary))"
            strokeWidth="1.4"
            markerEnd="url(#mf-arr-linked)"
          />
          <path
            d="M 412 236 Q 456 196 490 128"
            fill="none"
            stroke="rgb(var(--text-secondary))"
            strokeWidth="1.4"
            markerEnd="url(#mf-arr-linked)"
          />
          <path
            d="M 518 124 Q 542 170 538 226"
            fill="none"
            stroke="rgb(var(--text-secondary))"
            strokeWidth="1.4"
            markerEnd="url(#mf-arr-linked)"
          />
          <path
            d="M 558 232 Q 576 218 584 202"
            fill="none"
            stroke="rgb(var(--text-secondary))"
            strokeWidth="1.4"
            markerEnd="url(#mf-arr-linked)"
          />
        </g>
      )}

      {/* Primary FIFO Path Edges (Success Green) */}
      <path
        d="M 108 164 Q 148 134 192 114"
        fill="none"
        stroke="rgb(var(--status-success))"
        strokeWidth="2.4"
        strokeOpacity={activeHopIdx >= 0 ? 1 : 0.2}
        className={flowClass}
        markerEnd="url(#mf-arr-fifo)"
      />
      <path
        d="M 248 108 Q 298 118 346 146"
        fill="none"
        stroke="rgb(var(--status-success))"
        strokeWidth="2.4"
        strokeOpacity={activeHopIdx >= 1 ? 1 : 0.2}
        className={flowClass}
        markerEnd="url(#mf-arr-fifo)"
      />
      <path
        d="M 398 148 Q 436 122 478 108"
        fill="none"
        stroke="rgb(var(--status-success))"
        strokeWidth="2.4"
        strokeOpacity={activeHopIdx >= 2 ? 1 : 0.2}
        className={flowClass}
        markerEnd="url(#mf-arr-fifo)"
      />
      <path
        d="M 530 112 Q 558 134 584 162"
        fill="none"
        stroke="rgb(var(--status-success))"
        strokeWidth="2.4"
        strokeOpacity={activeHopIdx >= 3 ? 1 : 0.2}
        className={flowClass}
        markerEnd="url(#mf-arr-fifo)"
      />

      {/* Return to Origin Dashed Edge */}
      <path
        d="M 352 178 Q 230 242 108 190"
        fill="none"
        stroke="rgb(var(--risk-4))"
        strokeWidth="1.8"
        strokeDasharray="5 4"
        strokeOpacity={activeHopIdx >= 4 ? 0.95 : 0.2}
        markerEnd="url(#mf-arr-return)"
      />

      {/* Amount Pill Badges */}
      <EdgeAmountBadge x={152} y={118} label={nodes.amt1} width={88} />
      <EdgeAmountBadge x={304} y={108} label={nodes.amt2} width={88} />
      <EdgeAmountBadge x={442} y={112} label={nodes.amt3} width={88} />
      <EdgeAmountBadge x={568} y={122} label={nodes.amt4} width={88} />
      <EdgeAmountBadge x={326} y={208} label={nodes.retAmt} width={144} borderColor="rgb(var(--risk-4))" />

      {/* Node 1: Origin (Success Green) */}
      <g {...getSvgNodeProps(`Account ${nodes.origin}`, onSelectNode)}>
        <circle cx="84" cy="176" r="24" fill="var(--svg-origin-bg)" stroke="rgb(var(--status-success))" strokeWidth="2" />
        <BankIcon x={84} y={176} color="rgb(var(--status-success))" />
        <text x="84" y="216" textAnchor="middle" fill="rgb(var(--status-success))" fontFamily="JetBrains Mono, monospace" fontSize="12">
          {nodes.origin}
        </text>
        <text x="84" y="232" textAnchor="middle" fill="rgb(var(--text-secondary))" fontFamily="Inter, sans-serif" fontSize="12">
          Origin
        </text>
      </g>

      {/* Node 2: Flagged Hop 1 (Risk Ramp + Exposure Halo) */}
      <g {...getSvgNodeProps(`Account ${nodes.hop1}`, onSelectNode)}>
        {layers.exposureHalos && (
          <circle cx="222" cy="104" r="32" fill="var(--svg-halo)" fillOpacity="var(--svg-halo-opacity)" />
        )}
        <circle cx="222" cy="104" r="24" fill="rgb(var(--bg-surface))" stroke="rgb(var(--risk-4))" strokeWidth="2" />
        <BankIcon x={222} y={104} color="rgb(var(--risk-4))" />
        <text x="222" y="144" textAnchor="middle" fill="rgb(var(--risk-4))" fontFamily="JetBrains Mono, monospace" fontSize="12">
          {nodes.hop1}
        </text>
      </g>

      {/* Node 3: Flagged Hop 2 (Risk Ramp + Exposure Halo) */}
      <g {...getSvgNodeProps(`Account ${nodes.hop2}`, onSelectNode)}>
        {layers.exposureHalos && (
          <circle cx="372" cy="158" r="32" fill="var(--svg-halo)" fillOpacity="var(--svg-halo-opacity)" />
        )}
        <circle cx="372" cy="158" r="24" fill="rgb(var(--bg-surface))" stroke="rgb(var(--risk-4))" strokeWidth="2" />
        <BankIcon x={372} y={158} color="rgb(var(--risk-4))" />
        <text x="372" y="198" textAnchor="middle" fill="rgb(var(--risk-4))" fontFamily="JetBrains Mono, monospace" fontSize="12">
          {nodes.hop2}
        </text>
      </g>

      {/* Node 4: Unflagged Hop 3 (Neutral Grey Ring) */}
      <g {...getSvgNodeProps(`Account ${nodes.hop3}`, onSelectNode)}>
        <circle cx="506" cy="104" r="24" fill="rgb(var(--bg-surface))" stroke="rgb(var(--text-secondary))" strokeWidth="1.8" />
        <BankIcon x={506} y={104} color="rgb(var(--text-primary))" />
        <text x="506" y="144" textAnchor="middle" fill="rgb(var(--text-primary))" fontFamily="JetBrains Mono, monospace" fontSize="12">
          {nodes.hop3}
        </text>
      </g>

      {/* Node 5: Downstream Exposure (Violet Exposure Ring + Halo) */}
      <g {...getSvgNodeProps(`Downstream ${nodes.downstream}`, onSelectNode)}>
        {layers.exposureHalos && (
          <circle cx="606" cy="182" r="34" fill="var(--svg-halo)" fillOpacity="var(--svg-halo-opacity)" />
        )}
        <circle cx="606" cy="182" r="24" fill="rgb(var(--bg-surface))" stroke="rgb(var(--exposure-default))" strokeWidth="2" />
        <BankIcon x={606} y={182} color="rgb(var(--exposure-default))" />
        <text x="606" y="222" textAnchor="middle" fill="rgb(var(--exposure-default))" fontFamily="JetBrains Mono, monospace" fontSize="12">
          {nodes.downstream}
        </text>
        <text x="606" y="238" textAnchor="middle" fill="rgb(var(--text-secondary))" fontFamily="Inter, sans-serif" fontSize="12">
          Downstream
        </text>
      </g>

      {/* Supporting Unflagged Linked Accounts (Bottom Row, Neutral Grey) */}
      {layers.feederCohort && (
        <>
          <g {...getSvgNodeProps(`Account ${nodes.linked1}`, onSelectNode)}>
            <circle cx="228" cy="238" r="21" fill="rgb(var(--bg-surface))" stroke="rgb(var(--border-default))" strokeWidth="1.6" />
            <BankIcon x={228} y={238} color="rgb(var(--text-secondary))" />
            <text x="228" y="275" textAnchor="middle" fill="rgb(var(--text-secondary))" fontFamily="JetBrains Mono, monospace" fontSize="12">
              {nodes.linked1}
            </text>
          </g>

          <g {...getSvgNodeProps(`Account ${nodes.linked2}`, onSelectNode)}>
            <circle cx="394" cy="256" r="21" fill="rgb(var(--bg-surface))" stroke="rgb(var(--border-default))" strokeWidth="1.6" />
            <BankIcon x={394} y={256} color="rgb(var(--text-secondary))" />
            <text x="394" y="293" textAnchor="middle" fill="rgb(var(--text-secondary))" fontFamily="JetBrains Mono, monospace" fontSize="12">
              {nodes.linked2}
            </text>
          </g>

          <g {...getSvgNodeProps(`Account ${nodes.linked3}`, onSelectNode)}>
            <circle cx="538" cy="250" r="21" fill="rgb(var(--bg-surface))" stroke="rgb(var(--border-default))" strokeWidth="1.6" />
            <BankIcon x={538} y={250} color="rgb(var(--text-secondary))" />
            <text x="538" y="287" textAnchor="middle" fill="rgb(var(--text-secondary))" fontFamily="JetBrains Mono, monospace" fontSize="12">
              {nodes.linked3}
            </text>
          </g>
        </>
      )}
    </svg>
  );
}

export function DetectStage() {
  const { selectedAlert, selectedTarget, timezone, openRadialMenu, navigateStage } = useWorkbench();
  const [isEvidenceOpen, setIsEvidenceOpen] = useState(false);
  const [viewMode, setViewMode] = useState('network');
  const [isReplaying, setIsReplaying] = useState(false);

  // Timeline Scrubber & Layer Toggles
  const [activeHopIdx, setActiveHopIdx] = useState(FIFO_TRACE_ROWS.length - 1);
  const [layers, setLayers] = useState({
    exposureHalos: true,
    cycleEdges: true,
    feederCohort: true,
  });

  // Controls: Threshold, Exposure Lambda, Depth D=1/2, Locked Precomputed Window
  const [riskThreshold, setRiskThreshold] = useState(0.7);
  const [exposureLambda, setExposureLambda] = useState(0.4);
  const [depth, setDepth] = useState(1);
  const [timeWindow, setTimeWindow] = useState('14d');

  const isPrecomputedCached = timeWindow === '14d' && depth === 1;
  const activeHop = FIFO_TRACE_ROWS[activeHopIdx] || FIFO_TRACE_ROWS[0];

  useEffect(() => {
    if (!isReplaying) return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      setActiveHopIdx(FIFO_TRACE_ROWS.length - 1);
      setIsReplaying(false);
      return;
    }
    const timer = setInterval(() => {
      setActiveHopIdx((prev) => {
        if (prev >= FIFO_TRACE_ROWS.length - 1) {
          setIsReplaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, 650);
    return () => clearInterval(timer);
  }, [isReplaying]);

  const handleReplayFlow = () => {
    setActiveHopIdx(0);
    setIsReplaying(true);
  };

  const toggleLayer = (key) => {
    setLayers((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleExportJson = () => {
    const payload = {
      contract_version: RUN_META.contractVersion,
      selected_target: selectedTarget,
      controls: { risk_threshold: riskThreshold, exposure_lambda: exposureLambda, depth, time_window: timeWindow },
      alert: {
        id: selectedAlert.id,
        typology: selectedAlert.typology,
        accounts: selectedAlert.accounts,
        tx_edges: selectedAlert.txEdges,
        net_flow: selectedAlert.netFlow,
        risk: selectedAlert.risk,
        anchor_account: selectedAlert.anchorAccount,
        exposure: selectedAlert.exposure,
        reason_codes: selectedAlert.reasonCodes,
      },
      fifo_trace_sample: FIFO_TRACE_ROWS,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${selectedAlert.id.toLowerCase()}_evidence.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const tracedPath =
    selectedAlert.id === 'ALT-0419'
      ? 'AC-1A4C08 → AC-7F3K92 → AC-4B8M19 → AC-9D2P61 → EXT-99'
      : `AC-1A4C08 → ${selectedAlert.anchorAccount} → AC-8M4T12 → EXT-99`;

  return (
    <section id="stage-detect" className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
      {/* Left 7 Cols: Money Flow Network Graph */}
      <div className="xl:col-span-7 bg-slatepanel border border-hairline rounded-xl p-5 flex flex-col gap-4 relative">
        {/* Header matching Money Flow reference */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-headline text-headline-lg text-ink">Money flow</h1>
            <p className="font-mono text-mono-sm text-inkmuted mt-0.5 tabular-nums">
              {selectedAlert.id} / {selectedAlert.accounts} accounts · {selectedAlert.txEdges} transfers
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span
              className={`px-2 py-1 rounded border font-mono text-mono-sm ${
                selectedAlert.truncated
                  ? 'bg-amberdim border-ambercore text-ambertext'
                  : 'bg-slatecard border-hairline text-inkmuted'
              }`}
            >
              DFS {selectedAlert.dfsBudget} · {selectedAlert.truncated ? 'TRUNCATED' : '0 truncated'}
            </span>
            <button
              type="button"
              onClick={handleReplayFlow}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-tealdim border border-tealcore text-tealtext hover:bg-tealcore hover:text-accenton font-label text-label-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tealcore"
            >
              <span className="material-symbols-outlined text-body-sm" aria-hidden="true">
                play_arrow
              </span>
              <span>{isReplaying ? 'Replaying...' : 'Replay flow'}</span>
            </button>
          </div>
        </div>

        {/* Sub-header Bar: Network / FIFO lots tabs + ATTRIBUTION FIFO */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-y border-hairline py-2.5">
          <div className="flex items-center gap-2" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'network'}
              onClick={() => setViewMode('network')}
              className={`px-3 py-1 rounded-md font-label text-label-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tealcore ${
                viewMode === 'network'
                  ? 'bg-tealdim border border-tealcore text-tealtext'
                  : 'bg-slatecard border border-hairline text-inkmuted hover:text-ink'
              }`}
            >
              Network
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'lots'}
              onClick={() => setViewMode('lots')}
              className={`px-3 py-1 rounded-md font-label text-label-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tealcore ${
                viewMode === 'lots'
                  ? 'bg-tealdim border border-tealcore text-tealtext'
                  : 'bg-slatecard border border-hairline text-inkmuted hover:text-ink'
              }`}
            >
              FIFO lots
            </button>
          </div>

          <div className="flex items-center gap-2 font-mono text-mono-sm">
            <span className="text-inkmuted">ATTRIBUTION</span>
            <span className="text-tealtext font-semibold">FIFO</span>
          </div>
        </div>

        {/* Layer Toggles */}
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Graph layer toggles">
          {[
            { key: 'exposureHalos', label: 'Exposure Halos' },
            { key: 'cycleEdges', label: 'Flowing Paths' },
            { key: 'feederCohort', label: 'Linked Accounts' },
          ].map((layer) => (
            <button
              key={layer.key}
              type="button"
              aria-pressed={layers[layer.key]}
              onClick={() => toggleLayer(layer.key)}
              className={`px-2.5 py-1 rounded-md border font-mono text-mono-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tealcore ${
                layers[layer.key]
                  ? 'bg-tealdim border-tealcore text-tealtext'
                  : 'bg-obsidian border-hairline text-inkmuted hover:text-ink'
              }`}
            >
              {layer.label}
            </button>
          ))}
        </div>

        {/* Graph Canvas or FIFO Lots View */}
        <div className="bg-obsidian border border-hairline rounded-lg p-3 graph-grid relative">
          {viewMode === 'network' ? (
            <MoneyFlowGraphSvg
              alert={selectedAlert}
              layers={layers}
              activeHopIdx={activeHopIdx}
              onSelectNode={openRadialMenu}
            />
          ) : (
            <div className="p-2 flex flex-col gap-2">
              {FIFO_TRACE_ROWS.map((row) => (
                <div
                  key={row.txId}
                  className="p-2.5 rounded-lg bg-slatepanel border border-hairline flex flex-wrap items-center justify-between gap-2 font-mono text-mono-sm"
                >
                  <span className="text-tealtext">{row.txId}</span>
                  <span className="text-ink">{row.hop}</span>
                  <span className="text-inkmuted">{formatTimestamp(row.timestamp, timezone)}</span>
                  <span className={row.isSink ? 'text-risk5' : 'text-emeraldtext'}>{row.amount}</span>
                </div>
              ))}
            </div>
          )}

          {/* Legend matching Money Flow reference */}
          <div
            aria-label="Network graph legend"
            className="mt-2 pt-2.5 border-t border-hairline flex flex-wrap items-center gap-x-5 gap-y-2 font-body text-body-sm text-inkmuted"
          >
            <span className="inline-flex items-center gap-2">
              <span className="w-4 h-[2px] bg-[#34D399]" />
              <span>FIFO path</span>
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="w-4 border-t-2 border-dashed border-[#E07A70]" />
              <span>Return to origin</span>
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="w-4 h-[2px] bg-[#64748B]" />
              <span>Linked transfer</span>
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="w-4 h-[2px] bg-exposure" />
              <span>Downstream exposure</span>
            </span>
          </div>

          {/* Traced Lot Footer matching reference */}
          <div className="mt-3 pt-3 border-t border-hairline flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="font-mono text-mono-sm">
                <span className="text-inkmuted">TRACED LOT / </span>
                <span className="text-tealtext">LOT-{selectedAlert.id.replace('ALT-', '0')}</span>
              </div>
              <p className="font-mono text-mono-md text-ink mt-0.5">{tracedPath}</p>
            </div>
            <div className="text-right">
              <p className="font-mono text-headline-md text-[#34D399] tabular-nums">{selectedAlert.netFlow}</p>
              <span className="font-body text-body-sm text-inkmuted">Attributed downstream</span>
            </div>
          </div>

          {/* Timeline Scrubber */}
          <div className="mt-3 px-3 py-2 rounded-lg bg-slatepanel/90 border border-hairline flex flex-col gap-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-mono-sm">
              <label htmlFor="timeline-scrubber" className="text-inkmuted">
                Timeline Scrubber ({activeHopIdx + 1}/{FIFO_TRACE_ROWS.length} hops)
              </label>
              <span className="text-tealtext">{formatTimestamp(activeHop.timestamp, timezone)}</span>
            </div>
            <input
              id="timeline-scrubber"
              type="range"
              min={0}
              max={FIFO_TRACE_ROWS.length - 1}
              step={1}
              value={activeHopIdx}
              onChange={(e) => {
                setIsReplaying(false);
                setActiveHopIdx(Number(e.target.value));
              }}
              className="w-full accent-tealcore cursor-pointer"
            />
          </div>

          {/* Quick Actions Bar */}
          <div
            id="quick-actions-bar"
            className="mt-3 p-3 rounded-xl bg-slatepanel border border-tealcore flex flex-wrap items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-tealcore spine-node-glow" />
              <span id="quick-actions-target-label" className="font-mono text-mono-sm text-tealtext">
                Selected: {selectedTarget}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Quick actions">
              <button
                type="button"
                onClick={() => navigateStage('attribute')}
                className="px-3 py-1 rounded-full bg-slatecard border border-hairline text-ink hover:border-tealcore font-label text-label-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tealcore"
              >
                Trace
              </button>
              <button
                type="button"
                aria-expanded={isEvidenceOpen}
                onClick={() => setIsEvidenceOpen((open) => !open)}
                className={`px-3 py-1 rounded-full border font-label text-label-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tealcore ${
                  isEvidenceOpen
                    ? 'bg-tealdim border-tealcore text-tealtext'
                    : 'bg-slatecard border-hairline text-ink hover:border-tealcore'
                }`}
              >
                Evidence
              </button>
              <button
                type="button"
                onClick={handleExportJson}
                className="px-3 py-1 rounded-full bg-slatecard border border-hairline text-ink hover:border-tealcore font-label text-label-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tealcore"
              >
                Export JSON
              </button>
            </div>
          </div>

          {/* Evidence Drawer */}
          {isEvidenceOpen && (
            <div
              role="region"
              aria-label="Evidence drawer"
              className="mt-3 p-4 rounded-xl bg-slatepanel border border-hairline flex flex-col gap-3"
            >
              <div className="flex items-center justify-between border-b border-hairline pb-2">
                <span className="font-headline text-headline-md text-ink">
                  Evidence Drawer — {selectedAlert.id}
                </span>
                <button
                  type="button"
                  onClick={() => setIsEvidenceOpen(false)}
                  className="font-label text-label-sm text-inkmuted hover:text-ink"
                >
                  Close
                </button>
              </div>
              <div className="grid grid-cols-3 gap-3 font-mono text-mono-sm">
                <div className="p-2.5 rounded-lg bg-slatecard border border-hairline">
                  <span className="text-inkmuted block">Anchor</span>
                  <span className="text-ink">{selectedAlert.anchorAccount}</span>
                </div>
                <div className="p-2.5 rounded-lg bg-slatecard border border-hairline">
                  <span className="text-inkmuted block">Net Flow</span>
                  <span className="text-ink">{selectedAlert.netFlow}</span>
                </div>
                <div className="p-2.5 rounded-lg bg-slatecard border border-hairline">
                  <span className="text-inkmuted block">Base Risk</span>
                  <span className={selectedAlert.riskColor}>{selectedAlert.risk}</span>
                </div>
              </div>
              <div className="flex flex-col gap-1.5">
                <span className="font-label text-label-sm text-inkmuted">Supporting Reason Codes</span>
                {selectedAlert.reasonCodes.map((rc, i) => (
                  <p key={i} className="p-2.5 rounded-lg bg-slatecard border border-hairline font-body text-body-sm text-ink">
                    {rc}
                  </p>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Right 5 Cols: Metric Tiles + Controls + Six Detectors + Exposure */}
      <div className="xl:col-span-5 flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-3">
          <div className="p-3 rounded-xl bg-slatepanel border border-hairline">
            <span className="font-label text-label-sm text-inkmuted">Hold Median</span>
            <p className="font-mono text-headline-md text-tealtext mt-0.5 tabular-nums">{selectedAlert.holdMedian}</p>
          </div>
          <div className="p-3 rounded-xl bg-slatepanel border border-hairline">
            <span className="font-label text-label-sm text-inkmuted">Retention</span>
            <p className="font-mono text-headline-md text-ambertext mt-0.5 tabular-nums">{selectedAlert.retention}</p>
          </div>
        </div>

        {/* Workbench Controls */}
        <PanelCard>
          <div className="flex items-center justify-between">
            <h2 className="font-headline text-headline-md text-ink">Detection Controls</h2>
            <span className="px-2 py-0.5 rounded bg-slatecard border border-hairline font-mono text-mono-sm text-tealtext">
              Precomputed
            </span>
          </div>

          <div className="flex flex-col gap-3">
            <div>
              <div className="flex justify-between font-mono text-mono-sm mb-1">
                <label htmlFor="ctrl-threshold" className="text-inkmuted">
                  Risk Threshold
                </label>
                <span className="text-ink tabular-nums">{riskThreshold.toFixed(2)}</span>
              </div>
              <input
                id="ctrl-threshold"
                type="range"
                min={0.5}
                max={0.95}
                step={0.05}
                value={riskThreshold}
                onChange={(e) => setRiskThreshold(Number(e.target.value))}
                className="w-full accent-tealcore cursor-pointer"
              />
            </div>

            <div>
              <div className="flex justify-between font-mono text-mono-sm mb-1">
                <label htmlFor="ctrl-exposure" className="text-exposure">
                  Exposure Weight (λ)
                </label>
                <span className="text-exposure tabular-nums">{exposureLambda.toFixed(2)}</span>
              </div>
              <input
                id="ctrl-exposure"
                type="range"
                min={0}
                max={0.8}
                step={0.05}
                value={exposureLambda}
                onChange={(e) => setExposureLambda(Number(e.target.value))}
                className="w-full accent-exposure cursor-pointer"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <span className="font-label text-label-sm text-inkmuted">Exposure Depth</span>
              <div className="inline-flex rounded-lg border border-hairline overflow-hidden" role="group" aria-label="Exposure depth">
                {[1, 2].map((d) => (
                  <button
                    key={d}
                    type="button"
                    aria-pressed={depth === d}
                    onClick={() => setDepth(d)}
                    className={`px-3 py-1 font-mono text-mono-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tealcore ${
                      depth === d ? 'bg-tealdim text-tealtext' : 'bg-slatecard text-inkmuted hover:text-ink'
                    }`}
                  >
                    D={d}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-label text-label-sm text-inkmuted">Time Window (Locked)</span>
              <select
                aria-label="Precomputed time window"
                value={timeWindow}
                onChange={(e) => setTimeWindow(e.target.value)}
                className="px-2.5 py-1 rounded-lg bg-slatecard border border-hairline font-mono text-mono-sm text-ink focus:border-tealcore focus:ring-0"
              >
                <option value="14d">14d (Precomputed)</option>
                <option value="7d">7d (Uncached)</option>
                <option value="30d">30d (Uncached)</option>
              </select>
            </div>

            {!isPrecomputedCached && (
              <div className="p-2.5 rounded-lg bg-amberdim border border-ambercore flex items-center justify-between gap-2">
                <span className="font-mono text-mono-sm text-ambertext">
                  Configuration not cached ({timeWindow}, D={depth})
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setTimeWindow('14d');
                    setDepth(1);
                  }}
                  className="px-2 py-0.5 rounded bg-obsidian border border-ambercore font-mono text-mono-sm text-ambertext hover:bg-ambercore hover:text-accenton"
                >
                  Reset
                </button>
              </div>
            )}
          </div>
        </PanelCard>

        <PanelCard>
          <h2 className="font-headline text-headline-md text-ink">Active Detectors &amp; Exposure</h2>
          <div className="grid grid-cols-2 gap-2.5">
            {ACTIVE_DETECTORS.map((d) => (
              <div key={d.key} className="p-3 rounded-lg bg-slatecard border border-hairline">
                <span className="font-body text-body-sm text-inkmuted">{d.label}</span>
                <p className={`font-mono text-mono-md ${d.valueColor} mt-0.5 tabular-nums`}>{d.value}</p>
              </div>
            ))}
          </div>
          <div className="pt-3 border-t border-hairline flex flex-col gap-2">
            {selectedAlert.exposure.map((bar) => (
              <ProgressBar
                key={bar.label}
                label={bar.label}
                value={bar.value}
                pct={bar.pct}
                labelClass={bar.textClass}
                textClass="text-ink"
                barClass={bar.barClass}
                heightClass="h-2"
              />
            ))}
          </div>
        </PanelCard>

        <PanelCard className="gap-2">
          <span className="font-label text-label-sm text-inkmuted">Deterministic Reason Codes</span>
          {selectedAlert.reasonCodes.map((code, idx) => (
            <p
              key={idx}
              className={`p-3 rounded-lg bg-slatecard border border-hairline font-body text-body-sm text-ink ${
                idx === 0 ? 'text-balance' : ''
              }`}
            >
              {code}
            </p>
          ))}
        </PanelCard>
      </div>
    </section>
  );
}
