import { Fragment, useMemo, useState } from 'react';
import { useWorkbench } from '../context/WorkbenchContext';
import { PanelCard } from '../components/ui/PanelCard';
import { CONSOLIDATED_ALERTS, DETECTOR_BREAKDOWN, RUN_META } from '../data/pipelineData';

const DETECTOR_MAP = Object.fromEntries(DETECTOR_BREAKDOWN.map((d) => [d.key, d]));

export function ConsolidateStage() {
  const { selectAlert, navigateStage } = useWorkbench();
  const [search, setSearch] = useState('');
  const [detectorFilter, setDetectorFilter] = useState('all');
  const [onlyUncertain, setOnlyUncertain] = useState(false);
  const [expandedIds, setExpandedIds] = useState(() => new Set(['ALT-0419']));

  const toggleExpand = (id) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const filteredAlerts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return CONSOLIDATED_ALERTS.filter((alert) => {
      if (detectorFilter !== 'all' && !alert.detectors.includes(detectorFilter)) return false;
      if (onlyUncertain && !alert.mergeUncertain) return false;
      if (q) {
        const hay = `${alert.id} ${alert.typology} ${alert.primaryReason} ${alert.anchorAccount}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [search, detectorFilter, onlyUncertain]);

  return (
    <section id="stage-consolidate" className="flex flex-col gap-5">
      <div className="bg-slatepanel border border-hairline rounded-xl p-6 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-headline text-headline-lg text-ink">Alert Queue — One Alert per Network</h1>
            <p className="font-body text-body-md text-inkmuted">
              Filter by detector or merge certainty, expand child findings, or open any alert in Network Investigation.
            </p>
          </div>
          <span className="font-mono text-mono-sm text-ambertext tabular-nums">
            {RUN_META.consolidatedAlertsCount} consolidated alerts
          </span>
        </div>

        {/* Queue Filters & Detector Chips */}
        <div className="flex flex-col gap-3 p-3.5 rounded-lg bg-slatecard/60 border border-hairline">
          <div className="flex flex-wrap items-center gap-3">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter alerts by ID, typology, account, or reason..."
              aria-label="Filter alerts"
              className="flex-1 min-w-[220px] px-3 py-1.5 rounded-lg bg-obsidian border border-hairline text-body-sm text-ink placeholder-inkmuted focus:border-tealcore focus:ring-0 focus:outline-none"
            />
            <button
              type="button"
              aria-pressed={onlyUncertain}
              onClick={() => setOnlyUncertain((v) => !v)}
              className={`px-3 py-1.5 rounded-lg border font-mono text-mono-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tealcore ${
                onlyUncertain
                  ? 'bg-amberdim border-ambercore text-ambertext'
                  : 'bg-obsidian border-hairline text-inkmuted hover:text-ink'
              }`}
            >
              merge uncertain only
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by detector">
            <button
              type="button"
              onClick={() => setDetectorFilter('all')}
              className={`px-2.5 py-1 rounded-full border font-mono text-mono-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tealcore ${
                detectorFilter === 'all'
                  ? 'bg-tealdim border-tealcore text-tealtext'
                  : 'bg-obsidian border-hairline text-inkmuted hover:text-ink'
              }`}
            >
              All ({CONSOLIDATED_ALERTS.length})
            </button>
            {DETECTOR_BREAKDOWN.map((det) => {
              const active = detectorFilter === det.key;
              return (
                <button
                  key={det.key}
                  type="button"
                  onClick={() => setDetectorFilter(det.key)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border font-mono text-mono-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tealcore ${
                    active
                      ? 'bg-slatepanel border-tealcore text-ink'
                      : 'bg-obsidian border-hairline text-inkmuted hover:text-ink'
                  }`}
                >
                  <span className={`w-2 h-2 rounded-full ${det.barClass}`} />
                  <span>{det.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Consolidated Alerts Table with 3 Score Pills & Expandable Child Findings */}
        <div className="overflow-x-auto border border-hairline rounded-lg">
          <table className="w-full text-left border-collapse">
            <thead className="bg-slatecard border-b border-hairline">
              <tr>
                <th className="px-4 py-3 font-label text-label-sm text-inkmuted">Alert / Detectors</th>
                <th className="px-4 py-3 font-label text-label-sm text-inkmuted">Typology &amp; Reason</th>
                <th className="px-4 py-3 text-right font-label text-label-sm text-inkmuted">Net Flow</th>
                <th className="px-4 py-3 font-label text-label-sm text-inkmuted">
                  Scores (Risk · Exposure · Priority)
                </th>
                <th className="px-4 py-3 text-right font-label text-label-sm text-inkmuted">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline">
              {filteredAlerts.map((alert) => {
                const isExpanded = expandedIds.has(alert.id);
                return (
                  <Fragment key={alert.id}>
                    <tr className="hover:bg-slatehover/60">
                      <td className="px-4 py-3 align-top">
                        <div className="flex items-center gap-2">
                          <span className={`font-mono text-mono-md ${alert.idColor} tabular-nums`}>{alert.id}</span>
                          {alert.mergeUncertain && (
                            <span className="px-1.5 py-0.5 rounded bg-amberdim border border-ambercore text-ambertext font-mono text-mono-sm">
                              merge uncertain
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap gap-1 mt-1.5">
                          {alert.detectors.map((detKey) => {
                            const det = DETECTOR_MAP[detKey];
                            if (!det) return null;
                            return (
                              <span
                                key={detKey}
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-obsidian border border-hairline font-mono text-mono-sm text-inkmuted"
                              >
                                <span className={`w-1.5 h-1.5 rounded-full ${det.barClass}`} />
                                <span>{det.label}</span>
                              </span>
                            );
                          })}
                        </div>
                      </td>
                      <td className="px-4 py-3 align-top">
                        <div className="font-body text-body-md text-ink">{alert.typology}</div>
                        <div className="font-body text-body-sm text-inkmuted mt-0.5">{alert.primaryReason}</div>
                        <div className="font-mono text-mono-sm text-inkmuted mt-1">{alert.accounts} accounts</div>
                      </td>
                      <td className="px-4 py-3 text-right align-top font-mono text-mono-md tabular-nums text-ink">
                        {alert.netFlow}
                      </td>
                      <td className="px-4 py-3 align-top">
                        <div className="flex flex-wrap items-center gap-1.5 font-mono text-mono-sm tabular-nums">
                          <span className={`px-2 py-0.5 rounded bg-slatecard border border-hairline ${alert.riskColor}`}>
                            Risk {alert.risk}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-exposure/15 border border-exposure/50 text-exposure">
                            Exp {alert.exposureScore}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-tealdim border border-tealcore text-tealtext">
                            Prio {alert.priorityScore}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right align-top">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            aria-expanded={isExpanded}
                            onClick={() => toggleExpand(alert.id)}
                            className="px-2.5 py-1 rounded-md bg-slatecard border border-hairline hover:border-tealcore font-label text-label-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tealcore"
                          >
                            {isExpanded ? 'Hide findings' : `Findings (${alert.childFindings.length})`}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              selectAlert(alert.id);
                              navigateStage('detect');
                            }}
                            className="px-2.5 py-1 rounded-md bg-tealdim border border-tealcore text-tealtext hover:bg-tealcore hover:text-accenton font-label text-label-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tealcore"
                          >
                            Investigate
                          </button>
                        </div>
                      </td>
                    </tr>
                    {isExpanded && (
                      <tr className="bg-obsidian/70">
                        <td colSpan={5} className="px-4 py-3">
                          <div className="flex flex-col gap-2">
                            <span className="font-label text-label-sm text-inkmuted">
                              Expandable Child Detector Findings ({alert.childFindings.length})
                            </span>
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                              {alert.childFindings.map((cf, i) => (
                                <div
                                  key={i}
                                  className="p-2.5 rounded-lg bg-slatepanel border border-hairline flex flex-col gap-1"
                                >
                                  <div className="flex items-center justify-between font-mono text-mono-sm">
                                    <span className="text-ink">{cf.detector}</span>
                                    <span className="text-tealtext">{cf.score}</span>
                                  </div>
                                  <p className="font-body text-body-sm text-inkmuted">{cf.summary}</p>
                                </div>
                              ))}
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <PanelCard className="gap-2">
          <span className="font-label text-label-sm text-tealtext">Network Deduplication</span>
          <p className="font-body text-body-sm text-inkmuted">
            {RUN_META.rawFindingsCount} raw detector findings merged via overlapping account sets into{' '}
            {RUN_META.consolidatedAlertsCount} distinct network alerts.
          </p>
        </PanelCard>
        <PanelCard className="gap-2">
          <span className="font-label text-label-sm text-infocore">Structural Hub Exclusion</span>
          <p className="font-body text-body-sm text-inkmuted">
            {RUN_META.excludedHubsCount} high-degree payroll &amp; clearing hubs excluded prior to connected-component
            merging.
          </p>
        </PanelCard>
      </div>
    </section>
  );
}
