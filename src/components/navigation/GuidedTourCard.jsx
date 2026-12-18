import { useWorkbench } from '../../context/WorkbenchContext';

export function GuidedTourCard() {
  const { stages, tourActive, tourIdx, nextTourStep, prevTourStep, exitGuidedTour } = useWorkbench();

  if (!tourActive) return null;

  const currentStage = stages[tourIdx] || stages[0];
  const isLast = tourIdx === stages.length - 1;

  return (
    <div
      id="tour-caption-card"
      className="fixed bottom-24 left-6 z-50 max-w-sm bg-slatepanel border border-tealcore rounded-xl p-4 flex flex-col gap-3"
    >
      <div className="flex items-center justify-between">
        <span id="tour-step-badge" className="font-mono text-mono-sm text-tealtext">
          Stage {tourIdx + 1} of {stages.length} · {currentStage.label}
        </span>
        <button
          type="button"
          onClick={exitGuidedTour}
          className="text-inkmuted hover:text-ink font-label text-label-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tealcore"
        >
          Exit
        </button>
      </div>
      <p id="tour-step-text" className="font-body text-body-sm text-ink">
        {currentStage.desc}
      </p>
      <div className="flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={prevTourStep}
          disabled={tourIdx === 0}
          className="px-3 py-1 rounded-md bg-slatecard border border-hairline text-ink font-label text-label-sm hover:border-tealcore disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tealcore"
        >
          Back
        </button>
        <button
          type="button"
          onClick={nextTourStep}
          className="px-3 py-1 rounded-md bg-tealcore text-accenton font-label text-label-sm hover:bg-tealtext focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tealcore"
        >
          {isLast ? 'Finish' : 'Next'}
        </button>
      </div>
    </div>
  );
}
