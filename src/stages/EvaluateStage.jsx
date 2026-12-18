import { useState } from 'react';
import { PanelCard } from '../components/ui/PanelCard';
import { DataTable } from '../components/ui/DataTable';
import { EVALUATION_DATA } from '../data/pipelineData';

const TYPOLOGY_COLUMNS = [
  {
    key: 'typology',
    header: 'Typology',
    cellClass: () => 'font-body text-ink',
  },
  {
    key: 'l2',
    header: 'L2 Network Match',
    align: 'right',
    cellClass: () => 'text-emeraldtext',
  },
  {
    key: 'l3',
    header: 'L3 Strong Match',
    align: 'right',
    cellClass: () => 'text-tealtext',
  },
  {
    key: 'fp_per_1k',
    header: 'FP / 1k Legit',
    align: 'right',
    cellClass: () => 'text-ink',
  },
];

const ABLATION_COLUMNS = [
  {
    key: 'arm',
    header: 'Ablation Arm',
    cellClass: (row) => `font-body ${row.is_final ? 'text-ink font-medium' : 'text-inkmuted'}`,
  },
  {
    key: 'l2',
    header: 'L2 Match',
    align: 'right',
    cellClass: (row) => (row.is_final ? 'text-emeraldtext' : 'text-ink'),
  },
  {
    key: 'l3',
    header: 'L3 Strong',
    align: 'right',
    cellClass: (row) => (row.is_final ? 'text-tealtext' : 'text-ink'),
  },
  {
    key: 'fp_per_1k',
    header: 'FP / 1k Legit',
    align: 'right',
    cellClass: (row) => (row.is_final ? 'text-ambertext' : 'text-ink'),
    render: (row) => (
      <span>
        {row.fp_per_1k}{' '}
        <span className={row.is_final ? 'text-risk3' : 'text-inkmuted'}>({row.fp_note})</span>
      </span>
    ),
  },
];

const IBM_COLUMNS = [
  {
    key: 'pattern',
    header: 'Pattern Group',
    cellClass: (row) => `font-body ${row.is_not_targeted ? 'text-inkmuted' : 'text-ink'}`,
  },
  {
    key: 'status',
    header: 'Scope',
    cellClass: (row) =>
      row.is_not_targeted ? 'font-mono text-mono-sm text-ambertext' : 'font-mono text-mono-sm text-emeraldtext',
  },
  {
    key: 'recall',
    header: 'Tx Recall',
    align: 'right',
    cellClass: (row) => (row.is_not_targeted ? 'text-ambertext' : 'text-tealtext'),
  },
  {
    key: 'fp_per_1k',
    header: 'FP / 1k Legit',
    align: 'right',
    cellClass: () => 'text-inkmuted',
  },
];

export function EvaluateStage() {
  const [activeTab, setActiveTab] = useState('held-out');
  const { held_out: heldOut, ibm_hi_small: ibm } = EVALUATION_DATA;

  return (
    <section id="stage-evaluate" className="flex flex-col gap-5">
      <div className="bg-slatepanel border border-hairline rounded-xl p-6 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-headline text-headline-lg text-ink">Evaluation — Per-Typology &amp; Ablation</h1>
            <p className="font-body text-body-md text-inkmuted mt-0.5">
              Ground truth joined only at evaluation. Metrics reported per typology, never as one blended number.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {activeTab === 'held-out' ? (
              <span className="px-3 py-1 rounded-md bg-amberdim border border-ambercore text-ambertext font-mono text-mono-sm">
                {heldOut.badge}
              </span>
            ) : (
              <span className="px-3 py-1 rounded-md bg-slatecard border border-hairline text-infocore font-mono text-mono-sm">
                {ibm.badge}
              </span>
            )}
          </div>
        </div>

        {/* Evaluation Sub-Tabs */}
        <div className="flex items-center gap-2 border-b border-hairline pb-3" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'held-out'}
            onClick={() => setActiveTab('held-out')}
            className={`px-3.5 py-1.5 rounded-lg font-label text-label-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tealcore ${
              activeTab === 'held-out'
                ? 'bg-tealdim border border-tealcore text-tealtext'
                : 'bg-slatecard border border-hairline text-inkmuted hover:text-ink'
            }`}
          >
            Held-Out Ground Truth
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'ibm'}
            onClick={() => setActiveTab('ibm')}
            className={`px-3.5 py-1.5 rounded-lg font-label text-label-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tealcore ${
              activeTab === 'ibm'
                ? 'bg-tealdim border border-tealcore text-tealtext'
                : 'bg-slatecard border border-hairline text-inkmuted hover:text-ink'
            }`}
          >
            IBM HI-Small
          </button>
        </div>

        {activeTab === 'held-out' && (
          <div className="flex flex-col gap-5">
            <div>
              <h2 className="font-headline text-headline-md text-ink mb-3">Per-Typology Performance</h2>
              <DataTable
                columns={TYPOLOGY_COLUMNS}
                rows={heldOut.per_typology}
                rowKey={(row) => row.typology}
                bodyClassName="divide-y divide-hairline font-mono text-mono-sm tabular-nums"
              />
            </div>

            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <h2 className="font-headline text-headline-md text-ink">Four-Arm Ablation Comparison</h2>
                <span className="font-body text-body-sm text-ambertext">
                  Exposure propagation lifts recall while increasing false positives (1.42 → 1.89)
                </span>
              </div>
              <DataTable
                columns={ABLATION_COLUMNS}
                rows={heldOut.ablation_arms}
                rowKey={(row) => row.arm}
                bodyClassName="divide-y divide-hairline font-mono text-mono-sm tabular-nums"
              />
            </div>
          </div>
        )}

        {activeTab === 'ibm' && (
          <div className="flex flex-col gap-4">
            <DataTable
              columns={IBM_COLUMNS}
              rows={ibm.rows}
              rowKey={(row) => row.pattern}
              bodyClassName="divide-y divide-hairline font-mono text-mono-sm tabular-nums"
            />
            <PanelCard className="bg-slatecard/60 gap-1.5">
              <span className="font-label text-label-sm text-infocore">Comparability Note</span>
              <p className="font-body text-body-sm text-inkmuted">{ibm.comparability_note}</p>
            </PanelCard>
          </div>
        )}
      </div>
    </section>
  );
}
