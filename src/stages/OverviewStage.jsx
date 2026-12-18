import { useWorkbench } from '../context/WorkbenchContext';
import { PanelCard } from '../components/ui/PanelCard';
import { ProgressBar } from '../components/ui/ProgressBar';
import { DataTable } from '../components/ui/DataTable';
import { CountUpNumber } from '../components/ui/CountUpNumber';
import {
  CONSOLIDATED_ALERTS,
  DETECTOR_BREAKDOWN,
  OVERVIEW_METRICS,
  RUN_META,
  STAGE_HEALTH_CARDS,
} from '../data/pipelineData';

const PRIORITY_COLUMNS = [
  {
    key: 'id',
    header: 'Alert',
    headerPadding: 'px-3.5 py-2',
    cellPadding: 'px-3.5 py-2.5',
    cellClass: (row) => `font-mono text-mono-sm ${row.idColor} tabular-nums`,
  },
  {
    key: 'typology',
    header: 'Dominant Typology',
    headerPadding: 'px-3.5 py-2',
    cellPadding: 'px-3.5 py-2.5',
    cellClass: () => 'font-body text-body-sm text-ink',
  },
  {
    key: 'netFlow',
    header: 'Net Flow',
    align: 'right',
    headerPadding: 'px-3.5 py-2',
    cellPadding: 'px-3.5 py-2.5',
    cellClass: () => 'font-mono text-mono-sm tabular-nums',
  },
  {
    key: 'risk',
    header: 'Risk',
    align: 'right',
    headerPadding: 'px-3.5 py-2',
    cellPadding: 'px-3.5 py-2.5',
    cellClass: (row) => `font-mono text-mono-sm ${row.riskColor} tabular-nums`,
  },
];

export function OverviewStage() {
  const { navigateStage, selectAlert } = useWorkbench();

  return (
    <section id="stage-overview" className="flex flex-col gap-5">
      <div className="bg-slatepanel border border-hairline rounded-xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="font-mono text-mono-sm text-tealtext uppercase tracking-wider mb-1">
            {RUN_META.heroTagline}
          </p>
          <h1 className="font-headline text-headline-lg text-ink">TraceNet AML — Retrospective Pipeline</h1>
          <p className="font-body text-body-md text-inkmuted mt-1">
            Seven-stage deterministic network detection from Parquet validation to consolidated alerts and known limits.
          </p>
        </div>
      </div>

      {/* KPI Cards with Count-Up */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {OVERVIEW_METRICS.map((m) => (
          <div key={m.label} className="bg-slatepanel border border-hairline rounded-xl p-4">
            <span className="font-label text-label-sm text-inkmuted">{m.label}</span>
            <p className={`font-mono text-headline-lg ${m.valueColor} mt-1 tabular-nums`}>
              <CountUpNumber value={m.numericValue} decimals={m.decimals || 0} suffix={m.suffix || ''} />
            </p>
          </div>
        ))}
      </div>

      {/* 7-Stage Pipeline Health Strip */}
      <PanelCard>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-headline text-headline-md text-ink">Pipeline Stage Health</h2>
          <span className="font-mono text-mono-sm text-inkmuted tabular-nums">
            {RUN_META.completedTxCount} completed tx · {RUN_META.excludedCount} excluded · {RUN_META.quarantinedCount}{' '}
            quarantined
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {STAGE_HEALTH_CARDS.map((card) => (
            <button
              key={card.stageKey}
              type="button"
              onClick={() => navigateStage(card.stageKey)}
              className="text-left p-3.5 rounded-lg bg-slatecard border border-hairline hover:border-tealcore transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tealcore"
            >
              <div className="flex items-center justify-between">
                <span className="font-label text-label-sm text-ink">{card.title}</span>
                <span className={`font-mono text-mono-sm ${card.statusColor}`}>{card.status}</span>
              </div>
              <p className="font-body text-body-sm text-inkmuted mt-1">{card.subtitle}</p>
            </button>
          ))}
        </div>
      </PanelCard>

      {/* Priority Consolidated Alerts + 6-Detector Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <PanelCard className="lg:col-span-7">
          <div className="flex items-center justify-between">
            <h2 className="font-headline text-headline-md text-ink">Priority Consolidated Alerts</h2>
            <button
              type="button"
              onClick={() => navigateStage('consolidate')}
              className="font-label text-label-sm text-tealtext hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tealcore rounded"
            >
              View queue
            </button>
          </div>
          <DataTable
            columns={PRIORITY_COLUMNS}
            rows={CONSOLIDATED_ALERTS.slice(0, 3)}
            rowKey={(row) => row.id}
            onRowClick={(row) => {
              selectAlert(row.id);
              navigateStage('detect');
            }}
          />
        </PanelCard>

        <PanelCard className="lg:col-span-5">
          <h2 className="font-headline text-headline-md text-ink">Six-Detector Signal Breakdown</h2>
          <div className="flex flex-col gap-2.5">
            {DETECTOR_BREAKDOWN.map((item) => (
              <ProgressBar
                key={item.label}
                label={item.label}
                value={item.count}
                pct={item.pct}
                textClass={item.textClass}
                barClass={item.barClass}
              />
            ))}
          </div>
        </PanelCard>
      </div>
    </section>
  );
}
