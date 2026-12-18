import { KNOWN_LIMITS } from '../data/pipelineData';

export function LimitsStage() {
  return (
    <section id="stage-limits" className="flex flex-col gap-5">
      <div className="bg-slatepanel border border-hairline rounded-xl p-6 flex flex-col gap-4">
        <h1 className="font-headline text-headline-lg text-ink">Known Limits &amp; Scope</h1>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {KNOWN_LIMITS.map((limit) => (
            <div key={limit.title} className="p-4 rounded-lg bg-slatecard border border-hairline flex flex-col gap-1.5">
              <span className={`font-label text-label-sm ${limit.titleColor}`}>{limit.title}</span>
              <p className="font-body text-body-sm text-inkmuted">{limit.description}</p>
            </div>
          ))}
        </div>
        <div className="pt-3 border-t border-hairline flex flex-wrap items-center justify-between gap-2 font-mono text-mono-sm text-inkmuted">
          <span>Determinism: Fixed (timestamp, tx_id) order</span>
          <span>Ground Truth: Isolated until Stage 6</span>
        </div>
      </div>
    </section>
  );
}
