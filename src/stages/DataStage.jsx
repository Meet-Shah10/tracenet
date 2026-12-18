import { MetricCard, PanelCard, StageHeader } from '../components/ui/PanelCard';
import { DataTable } from '../components/ui/DataTable';
import { DATA_LIFECYCLE_GROUPS, DATA_METRICS, INGESTION_GATES, RUN_META } from '../data/pipelineData';

const GROUP_COLUMNS = [
  {
    key: 'reason',
    header: 'Reason',
    cellClass: () => 'text-ink',
  },
  {
    key: 'action',
    header: 'Disposition',
    cellClass: () => 'font-mono text-mono-sm text-inkmuted',
  },
  {
    key: 'rows',
    header: 'Rows',
    align: 'right',
    cellClass: () => 'font-mono text-mono-sm tabular-nums text-ink',
  },
];

export function DataStage() {
  return (
    <section id="stage-data" className="flex flex-col gap-5">
      <div className="bg-slatepanel border border-hairline rounded-xl p-6 flex flex-col gap-4">
        <StageHeader
          title="Pipeline & Run Validation"
          subtitle="DuckDB Parquet ingestion, single-currency enforcement, reversal ledger routing, and tie-group tracking."
          badge={
            <span className="px-3 py-1 rounded-md bg-emeralddim border border-emeraldcore text-emeraldtext font-mono text-mono-sm">
              0 mixed currencies · {RUN_META.currency} only
            </span>
          }
        />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {DATA_METRICS.map((m) => (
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
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 flex flex-col gap-4">
          {DATA_LIFECYCLE_GROUPS.map((grp) => {
            const totalRows = grp.items.reduce((sum, item) => sum + item.rows, 0);
            return (
              <PanelCard key={grp.group}>
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-headline text-headline-md text-ink">{grp.group}</h2>
                  <span className={`font-mono text-mono-sm tabular-nums ${grp.badge_color}`}>{totalRows} rows</span>
                </div>
                <DataTable
                  columns={GROUP_COLUMNS}
                  rows={grp.items}
                  rowKey={(row) => row.reason}
                  bodyClassName="divide-y divide-hairline font-body text-body-sm"
                />
                {grp.note && <p className="font-body text-body-sm text-tealtext">{grp.note}</p>}
              </PanelCard>
            );
          })}
        </div>

        <PanelCard className="lg:col-span-5 self-start">
          <h2 className="font-headline text-headline-md text-ink">Deterministic Ingestion Gates</h2>
          <div className="flex flex-col gap-2">
            {INGESTION_GATES.map((gate) => (
              <div
                key={gate.label}
                className="p-3 rounded-lg bg-slatecard border border-hairline flex items-center justify-between"
              >
                <span className="font-body text-body-sm text-ink">{gate.label}</span>
                <span className="font-mono text-mono-sm text-emeraldtext">{gate.status}</span>
              </div>
            ))}
          </div>
          <div className="pt-3 border-t border-hairline flex flex-col gap-1.5">
            <span className="font-label text-label-sm text-tealtext">Reversal Ledger Routing</span>
            <p className="font-body text-body-sm text-inkmuted">
              {RUN_META.reversalLedgerCount} linked reversals routed to the Reversal Ledger (restoring outstanding lots
              and adjusting forwarded amounts) rather than Excluded.
            </p>
          </div>
        </PanelCard>
      </div>
    </section>
  );
}

