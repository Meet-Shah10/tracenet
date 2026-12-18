import { useWorkbench } from '../context/WorkbenchContext';
import { MetricCard, PanelCard, StageHeader } from '../components/ui/PanelCard';
import { DataTable } from '../components/ui/DataTable';
import { ProgressBar } from '../components/ui/ProgressBar';
import { ProvenanceLotTimeline } from '../components/trace/ProvenanceLotTimeline';
import {
  ATTRIBUTE_METRICS,
  ATTRIBUTION_EXTRA,
  FIFO_TRACE_ROWS,
  formatTimestamp,
} from '../data/pipelineData';

const BADGE_STYLE_MAP = Object.fromEntries(
  ATTRIBUTION_EXTRA.confidenceBadges.map((b) => [b.state, b.color])
);

export function AttributeStage() {
  const { timezone } = useWorkbench();

  const traceColumns = [
    {
      key: 'timestamp',
      header: `Timestamp (${timezone})`,
      render: (row) => formatTimestamp(row.timestamp, timezone),
    },
    {
      key: 'txId',
      header: 'direct_tx_id',
      cellClass: (row) => (row.isSink ? 'text-risk4' : 'text-tealtext'),
    },
    {
      key: 'hop',
      header: 'Hop',
    },
    {
      key: 'seed',
      header: 'Origin Seed',
      cellClass: (row) => (row.isSink ? 'text-risk5' : 'text-ink'),
    },
    {
      key: 'confidence',
      header: 'Confidence',
      render: (row) => (
        <span
          className={`px-2 py-0.5 rounded border font-mono text-mono-sm ${
            BADGE_STYLE_MAP[row.confidence] || 'bg-slatecard border-hairline text-ink'
          }`}
        >
          {row.confidence}
        </span>
      ),
    },
    {
      key: 'amount',
      header: 'Net Settled',
      align: 'right',
      cellClass: (row) => (row.isSink ? 'text-risk5' : ''),
    },
  ];

  const lotPct = `${Math.round((ATTRIBUTION_EXTRA.activeQueueLots / ATTRIBUTION_EXTRA.maxQueueDepth) * 100)}%`;
  const slicePct = `${Math.round((ATTRIBUTION_EXTRA.activeSlices / ATTRIBUTION_EXTRA.maxSliceCap) * 100)}%`;

  return (
    <section id="stage-attribute" className="flex flex-col gap-5">
      <div className="bg-slatepanel border border-hairline rounded-xl p-6 flex flex-col gap-4">
        <StageHeader
          title="Money Trace — FIFO Lot Attribution"
          subtitle={
            <>
              Provenance-carrying lots in{' '}
              <code className="font-mono text-mono-sm text-ink bg-slatecard px-1.5 py-0.5 rounded border border-hairline">
                (timestamp, transaction_id)
              </code>{' '}
              order with minor-unit conservation.
            </>
          }
          badge={
            <span className="px-3 py-1 rounded-md bg-tealdim border border-tealcore text-tealtext font-mono text-mono-sm">
              0.8% compacted share
            </span>
          }
        />

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {ATTRIBUTE_METRICS.map((m) => (
            <MetricCard
              key={m.label}
              label={m.label}
              value={m.value}
              valueColor={m.valueColor}
              size="md"
              variant="card"
            />
          ))}
        </div>

        {/* Provenance Lot Timeline */}
        <ProvenanceLotTimeline />

        {/* Lot & Slice Capacity Bars + All 5 Confidence Badge States */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <PanelCard className="lg:col-span-5 bg-slatecard/50">
            <h2 className="font-headline text-headline-md text-ink">Lot &amp; Slice Bounds</h2>
            <ProgressBar
              label="Active Lot Queue Depth"
              value={`${ATTRIBUTION_EXTRA.activeQueueLots} / ${ATTRIBUTION_EXTRA.maxQueueDepth} lots`}
              pct={lotPct}
              textClass="text-tealtext"
              barClass="bg-tealcore"
              heightClass="h-2"
            />
            <ProgressBar
              label="Provenance Slice Cap"
              value={`${ATTRIBUTION_EXTRA.activeSlices} / ${ATTRIBUTION_EXTRA.maxSliceCap} slices`}
              pct={slicePct}
              textClass="text-infocore"
              barClass="bg-infocore"
              heightClass="h-2"
            />
          </PanelCard>

          <PanelCard className="lg:col-span-7 bg-slatecard/50">
            <h2 className="font-headline text-headline-md text-ink">Five Attribution Confidence States</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {ATTRIBUTION_EXTRA.confidenceBadges.map((badge) => (
                <div key={badge.state} className="p-2.5 rounded-lg bg-slatepanel border border-hairline flex flex-col gap-1">
                  <span className={`self-start px-2 py-0.5 rounded border font-mono text-mono-sm ${badge.color}`}>
                    {badge.state}
                  </span>
                  <span className="font-body text-body-sm text-inkmuted">{badge.desc}</span>
                </div>
              ))}
            </div>
          </PanelCard>
        </div>

        <DataTable
          columns={traceColumns}
          rows={FIFO_TRACE_ROWS}
          rowKey={(row) => row.txId}
          bodyClassName="divide-y divide-hairline font-mono text-mono-md tabular-nums"
        />

        {/* FIFO vs Naive Temporal Join Panel */}
        <PanelCard className="bg-slatecard/50">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-headline text-headline-md text-ink">FIFO Provenance vs. Naive Temporal Join</h2>
            <span className="font-mono text-mono-sm text-inkmuted">Planted chains &amp; cycles</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {ATTRIBUTION_EXTRA.fifoVsNaiveJoin.map((row) => (
              <div key={row.metric} className="p-3.5 rounded-lg bg-slatepanel border border-hairline flex flex-col gap-2">
                <span className="font-label text-label-sm text-inkmuted">{row.metric}</span>
                <div className="flex items-baseline justify-between font-mono tabular-nums">
                  <div>
                    <span className="text-mono-sm text-inkmuted block">FIFO</span>
                    <span className="text-headline-md text-emeraldtext">{row.fifo}</span>
                  </div>
                  <div className="text-right">
                    <span className="text-mono-sm text-inkmuted block">Naive Join</span>
                    <span className="text-headline-md text-risk3">{row.naive_join}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </PanelCard>
      </div>
    </section>
  );
}
