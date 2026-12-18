import { useWorkbench } from '../../context/WorkbenchContext';
import { RUN_META } from '../../data/pipelineData';

export function PersistentStrip() {
  const { timezone, toggleTimezone } = useWorkbench();

  return (
    <div
      aria-label="Run metadata strip"
      className="max-w-7xl w-full mx-auto px-4 sm:px-6 pb-2"
    >
      <div className="px-3.5 py-2 rounded-lg bg-slatepanel/80 border border-hairline flex flex-wrap items-center justify-between gap-2.5 font-mono text-mono-sm">
        <div className="flex flex-wrap items-center gap-2">
          <span className="px-2 py-0.5 rounded bg-slatecard border border-hairline text-ink">
            Window: {RUN_META.timeWindow}
          </span>
          <span className="px-2 py-0.5 rounded bg-slatecard border border-hairline text-inkmuted">
            Precomputed
          </span>
        </div>

        <div className="flex items-center gap-2.5">
          <span className="px-2.5 py-0.5 rounded bg-slatecard border border-hairline text-ink">
            Evidence, not proof
          </span>
          <button
            type="button"
            onClick={toggleTimezone}
            aria-label={`Switch timezone (currently ${timezone})`}
            className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded bg-slatecard border border-hairline hover:border-tealcore text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tealcore"
          >
            <span className={timezone === 'UTC' ? 'text-tealtext font-semibold' : 'text-inkmuted'}>UTC</span>
            <span className="text-inkmuted">/</span>
            <span className={timezone === 'IST' ? 'text-tealtext font-semibold' : 'text-inkmuted'}>IST</span>
          </button>
        </div>
      </div>
    </div>
  );
}
