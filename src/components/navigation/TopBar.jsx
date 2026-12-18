import { useWorkbench } from '../../context/WorkbenchContext';

export function TopBar() {
  const { activeStageKey, caseTrail, theme, navigateStage, selectAlert, openCommandPalette, startGuidedTour, toggleTheme } =
    useWorkbench();

  return (
    <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 pt-4 pb-2 flex flex-wrap items-center justify-between gap-3">
      {/* Top-Left: Dynamic Case Trail Breadcrumb */}
      <nav aria-label="Case trail" className="flex items-center gap-1.5 flex-wrap">
        <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-slatepanel border border-hairline text-tealtext font-mono text-mono-sm">
          <span className="material-symbols-outlined text-body-sm" aria-hidden="true">
            push_pin
          </span>
          <span>Case Trail</span>
        </span>
        <div id="case-trail-chips" className="flex items-center gap-1 flex-wrap">
          {caseTrail.map((item, idx) => {
            const isCurrentStage = idx === caseTrail.length - 1 || activeStageKey === item.stage;
            return (
              <span key={item.id} className="inline-flex items-center gap-1">
                {idx > 0 && (
                  <span className="text-inkmuted font-mono text-mono-sm" aria-hidden="true">
                    &gt;
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => {
                    if (item.alertId) {
                      selectAlert(item.alertId);
                    }
                    navigateStage(item.stage);
                  }}
                  className={`px-2 py-1 rounded-md bg-slatecard border hover:border-tealcore font-mono text-mono-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tealcore ${
                    isCurrentStage ? 'text-ink border-tealcore/60' : 'border-hairline text-inkmuted hover:text-ink'
                  }`}
                >
                  {item.label}
                </button>
              </span>
            );
          })}
        </div>
      </nav>

      {/* Top-Center: Search Chip (Opens Cmd+K Palette) */}
      <button
        type="button"
        id="cmdk-trigger"
        onClick={openCommandPalette}
        className="inline-flex items-center gap-3 px-3.5 py-1.5 rounded-full bg-slatepanel border border-hairline text-inkmuted hover:text-ink hover:border-tealcore transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tealcore"
      >
        <span className="material-symbols-outlined text-body-sm text-tealtext" aria-hidden="true">
          search
        </span>
        <span className="font-body text-body-sm">Search alerts, accounts, pages...</span>
        <kbd className="px-1.5 py-0.5 rounded bg-obsidian border border-hairline font-mono text-mono-sm text-inkmuted">
          ⌘K
        </kbd>
      </button>

      {/* Top-Right: Theme Toggle & Start Guided Tour Button */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slatepanel border border-hairline text-inkmuted hover:text-ink hover:border-tealcore font-label text-label-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tealcore"
        >
          <span className="material-symbols-outlined text-body-sm" aria-hidden="true">
            {theme === 'light' ? 'dark_mode' : 'light_mode'}
          </span>
          <span>{theme === 'light' ? 'Dark B' : 'Light B'}</span>
        </button>

        <button
          type="button"
          id="guided-tour-btn"
          onClick={startGuidedTour}
          className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-tealdim border border-tealcore text-tealtext hover:bg-tealcore hover:text-accenton font-label text-label-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tealcore"
        >
          <span className="material-symbols-outlined text-body-sm" aria-hidden="true">
            play_circle
          </span>
          <span>Start guided tour</span>
        </button>
      </div>
    </div>
  );
}
