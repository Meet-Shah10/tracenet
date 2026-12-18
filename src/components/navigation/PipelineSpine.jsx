import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { useWorkbench } from '../../context/WorkbenchContext';

export function PipelineSpine() {
  const {
    stages,
    activeStageIndex,
    activeStage,
    visitedStages,
    isSpineCollapsed,
    setIsSpineCollapsed,
    navigateStage,
  } = useWorkbench();

  const containerRef = useRef(null);
  const nodeRefs = useRef([]);
  const [trackGeom, setTrackGeom] = useState({ left: 24, width: 0, progressWidth: 0 });

  const recomputeTrack = useCallback(() => {
    if (isSpineCollapsed) return;
    const firstBtn = nodeRefs.current[0];
    const lastBtn = nodeRefs.current[stages.length - 1];
    const activeBtn = nodeRefs.current[activeStageIndex];
    if (!firstBtn || !lastBtn || !activeBtn) return;

    const firstCenter = firstBtn.offsetLeft + firstBtn.offsetWidth / 2;
    const lastCenter = lastBtn.offsetLeft + lastBtn.offsetWidth / 2;
    const activeCenter = activeBtn.offsetLeft + activeBtn.offsetWidth / 2;

    setTrackGeom({
      left: firstCenter,
      width: Math.max(0, lastCenter - firstCenter),
      progressWidth: Math.max(0, activeCenter - firstCenter),
    });
  }, [activeStageIndex, isSpineCollapsed, stages.length]);

  useLayoutEffect(() => {
    recomputeTrack();
    window.addEventListener('resize', recomputeTrack);
    let observer;
    if (typeof ResizeObserver !== 'undefined' && containerRef.current) {
      observer = new ResizeObserver(recomputeTrack);
      observer.observe(containerRef.current);
    }
    return () => {
      window.removeEventListener('resize', recomputeTrack);
      observer?.disconnect();
    };
  }, [recomputeTrack]);

  return (
    <nav
      id="pipeline-spine-nav"
      aria-label="Pipeline spine navigation"
      className="fixed bottom-0 left-0 right-0 md:bottom-5 md:left-1/2 md:right-auto md:-translate-x-1/2 z-40 spine-surface border-t md:border border-hairline md:rounded-[28px] h-[56px] px-3 md:px-5 flex items-center justify-between md:justify-center gap-2"
    >
      {/* Expanded Spine View */}
      {!isSpineCollapsed && (
        <div
          ref={containerRef}
          id="spine-expanded"
          className="relative flex items-center justify-between md:justify-center gap-2 md:gap-6 w-full md:w-auto overflow-x-auto md:overflow-visible"
        >
          {/* Connecting Track Line + Measured Active Teal Progress + Animated Drifting Particles */}
          <div
            className="hidden md:block absolute spine-track bg-hairline pointer-events-none overflow-hidden"
            style={{ left: `${trackGeom.left}px`, width: `${trackGeom.width}px` }}
          >
            <div
              id="spine-progress-line"
              className="h-full bg-tealcore transition-all duration-300"
              style={{ width: `${trackGeom.progressWidth}px` }}
            />
            <span className="spine-particle spine-particle-bar absolute top-0 left-0 w-3 bg-tealtext" />
            <span className="spine-particle-delayed spine-particle-bar absolute top-0 left-0 w-3 bg-tealtext" />
          </div>

          {/* Pipeline Nodes */}
          {stages.map((stage, idx) => {
            const isCurrent = idx === activeStageIndex;
            const isVisited = visitedStages.has(stage.key);

            let circleClass =
              'node-circle w-6 h-6 rounded-full bg-obsidian border-2 border-inkmuted text-inkmuted flex items-center justify-center text-[12px]';
            let labelClass =
              'text-[12px] leading-none font-medium text-inkmuted group-hover:text-ink min-w-0 max-w-full truncate';
            let tooltipClass =
              'spine-tooltip hidden group-hover:flex group-focus-visible:flex absolute -top-10 px-2.5 py-1 rounded-md bg-slatepanel border border-hairline font-mono text-mono-sm text-ink whitespace-nowrap pointer-events-none';
            let iconName = stage.icon;

            if (isCurrent) {
              circleClass =
                'node-circle w-6 h-6 rounded-full bg-tealcore border-2 border-tealtext text-accenton spine-node-glow flex items-center justify-center text-[12px]';
              labelClass =
                'text-[12px] leading-none font-semibold text-tealtext min-w-0 max-w-full truncate';
              tooltipClass =
                'spine-tooltip hidden group-hover:flex group-focus-visible:flex absolute -top-10 px-2.5 py-1 rounded-md bg-slatepanel border border-tealcore font-mono text-mono-sm text-tealtext whitespace-nowrap pointer-events-none';
              iconName = stage.icon;
            } else if (isVisited) {
              circleClass =
                'node-circle w-6 h-6 rounded-full bg-slatecard border-2 border-tealcore text-tealtext flex items-center justify-center text-[12px]';
              iconName = 'check';
            }

            return (
              <button
                key={stage.key}
                ref={(el) => {
                  nodeRefs.current[idx] = el;
                }}
                type="button"
                data-stage={stage.key}
                aria-current={isCurrent ? 'page' : undefined}
                onClick={() => navigateStage(stage.key)}
                className="spine-node group relative z-10 flex flex-col items-center gap-0.5 min-w-[48px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tealcore rounded-md"
              >
                <span className={tooltipClass}>{stage.tooltip}</span>
                <span className={circleClass}>
                  <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                    {iconName}
                  </span>
                </span>
                <span className={labelClass}>{stage.label}</span>
              </button>
            );
          })}

          {/* Collapse Spine Toggle */}
          <button
            type="button"
            onClick={() => setIsSpineCollapsed(true)}
            aria-label="Collapse pipeline spine"
            className="hidden md:flex ml-1 w-6 h-6 rounded-full bg-slatecard border border-hairline text-inkmuted hover:text-ink items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tealcore"
          >
            <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
              close_fullscreen
            </span>
          </button>
        </div>
      )}

      {/* Collapsed Pill State */}
      {isSpineCollapsed && (
        <button
          type="button"
          id="spine-collapsed"
          onClick={() => setIsSpineCollapsed(false)}
          className="flex items-center gap-2 px-3 py-1 text-tealtext font-label text-label-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tealcore"
        >
          <span className="w-2.5 h-2.5 rounded-full bg-tealcore spine-node-glow" />
          <span id="spine-collapsed-label">
            Stage {activeStageIndex + 1}: {activeStage.label}
          </span>
          <span className="material-symbols-outlined text-[14px] text-inkmuted" aria-hidden="true">
            open_in_full
          </span>
        </button>
      )}
    </nav>
  );
}
