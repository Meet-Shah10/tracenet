import { useEffect, useMemo, useRef, useState } from 'react';
import { useWorkbench } from '../../context/WorkbenchContext';
import { CONSOLIDATED_ALERTS, SEARCHABLE_ENTITIES } from '../../data/pipelineData';

export function CommandPalette() {
  const {
    stages,
    activeStageKey,
    isCommandPaletteOpen,
    closeCommandPalette,
    navigateStage,
    selectAlert,
    openRadialMenu,
    startGuidedTour,
  } = useWorkbench();

  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const modalRef = useRef(null);
  const inputRef = useRef(null);
  const itemRefs = useRef([]);
  const previousFocusRef = useRef(null);

  useEffect(() => {
    if (isCommandPaletteOpen) {
      previousFocusRef.current = document.activeElement;
      setQuery('');
      setActiveIndex(0);
      const timer = setTimeout(() => inputRef.current?.focus(), 10);
      return () => clearTimeout(timer);
    } else if (previousFocusRef.current && typeof previousFocusRef.current.focus === 'function') {
      previousFocusRef.current.focus();
      previousFocusRef.current = null;
    }
  }, [isCommandPaletteOpen]);

  const normalizedQuery = query.trim().toLowerCase();

  const allItems = useMemo(() => {
    const items = [];

    stages.forEach((stage, idx) => {
      const text = `${stage.title} ${stage.label} ${stage.desc}`.toLowerCase();
      if (!normalizedQuery || text.includes(normalizedQuery)) {
        items.push({
          id: `page:${stage.key}`,
          group: 'Pages',
          label: stage.title,
          meta: `Stage ${idx + 1}`,
          metaClass: stage.key === activeStageKey ? 'text-tealtext' : 'text-inkmuted',
          textClass: 'font-body text-body-sm text-ink',
          onSelect: () => {
            navigateStage(stage.key);
            closeCommandPalette();
          },
        });
      }
    });

    CONSOLIDATED_ALERTS.forEach((alert) => {
      const text = `${alert.id} ${alert.typology} ${alert.anchorAccount}`.toLowerCase();
      if (!normalizedQuery || text.includes(normalizedQuery)) {
        items.push({
          id: `alert:${alert.id}`,
          group: 'Accounts & Alerts',
          label: `${alert.id} · ${alert.typology}`,
          meta: alert.risk,
          metaClass: alert.riskColor,
          textClass: `font-mono text-mono-sm ${alert.idColor}`,
          onSelect: () => {
            selectAlert(alert.id);
            navigateStage('detect');
            closeCommandPalette();
          },
        });
      }
    });

    SEARCHABLE_ENTITIES.filter((e) => !CONSOLIDATED_ALERTS.some((a) => a.id === e.id)).forEach((entity) => {
      const text = `${entity.id} ${entity.title}`.toLowerCase();
      if (!normalizedQuery || text.includes(normalizedQuery)) {
        items.push({
          id: `entity:${entity.id}`,
          group: 'Accounts & Alerts',
          label: entity.title,
          meta: entity.meta,
          metaClass: entity.textColor,
          textClass: `font-mono text-mono-sm ${entity.textColor}`,
          onSelect: () => {
            openRadialMenu(entity.radialLabel);
            navigateStage(entity.targetStage);
            closeCommandPalette();
          },
        });
      }
    });

    const tourText = 'start guided pipeline tour';
    if (!normalizedQuery || tourText.includes(normalizedQuery)) {
      items.push({
        id: 'action:tour',
        group: 'Actions',
        label: 'Start Guided Pipeline Tour',
        meta: '7 stages',
        metaClass: 'text-inkmuted',
        textClass: 'font-body text-body-sm text-tealtext',
        onSelect: () => {
          closeCommandPalette();
          startGuidedTour();
        },
      });
    }

    return items;
  }, [
    stages,
    normalizedQuery,
    activeStageKey,
    navigateStage,
    closeCommandPalette,
    selectAlert,
    openRadialMenu,
    startGuidedTour,
  ]);

  useEffect(() => {
    setActiveIndex(0);
  }, [normalizedQuery]);

  useEffect(() => {
    const el = itemRefs.current[activeIndex];
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ block: 'nearest' });
    }
  }, [activeIndex]);

  const handleKeyDown = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (allItems.length > 0) {
        setActiveIndex((prev) => (prev + 1) % allItems.length);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (allItems.length > 0) {
        setActiveIndex((prev) => (prev - 1 + allItems.length) % allItems.length);
      }
    } else if (e.key === 'Enter') {
      if (allItems[activeIndex]) {
        e.preventDefault();
        allItems[activeIndex].onSelect();
      }
    } else if (e.key === 'Tab' && modalRef.current) {
      const focusable = modalRef.current.querySelectorAll(
        'button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])'
      );
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  };

  if (!isCommandPaletteOpen) return null;

  const groups = ['Pages', 'Accounts & Alerts', 'Actions'];
  let runningIdx = 0;

  return (
    <div
      id="cmdk-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cmdk-title"
      onKeyDown={handleKeyDown}
      onClick={(e) => {
        if (e.target === e.currentTarget) closeCommandPalette();
      }}
      className="fixed inset-0 z-50 bg-obsidian/80 flex items-start justify-center pt-24 px-4"
    >
      <div ref={modalRef} className="w-full max-w-lg bg-slatepanel border border-hairline rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-hairline flex items-center gap-2.5">
          <span className="material-symbols-outlined text-body-md text-tealtext" aria-hidden="true">
            search
          </span>
          <input
            ref={inputRef}
            id="cmdk-input"
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to page, account_id, alert, or action..."
            className="w-full bg-transparent border-0 text-body-md text-ink placeholder-inkmuted focus:ring-0 focus:outline-none"
          />
          <button
            type="button"
            onClick={closeCommandPalette}
            className="px-1.5 py-0.5 rounded bg-slatecard border border-hairline font-mono text-mono-sm text-inkmuted hover:text-ink"
          >
            Esc
          </button>
        </div>
        <div className="p-3 flex flex-col gap-3 max-h-80 overflow-y-auto">
          {allItems.length === 0 ? (
            <p className="px-2 py-4 text-center font-body text-body-sm text-inkmuted">
              No matching pages, alerts, or actions.
            </p>
          ) : (
            groups.map((groupName) => {
              const groupItems = allItems.filter((item) => item.group === groupName);
              if (groupItems.length === 0) return null;
              return (
                <div key={groupName}>
                  <span
                    id={groupName === 'Pages' ? 'cmdk-title' : undefined}
                    className="px-2 font-label text-label-sm text-inkmuted"
                  >
                    {groupName}
                  </span>
                  {groupItems.map((item) => {
                    const currentIdx = runningIdx++;
                    const isHighlighted = currentIdx === activeIndex;
                    return (
                      <button
                        key={item.id}
                        ref={(el) => {
                          itemRefs.current[currentIdx] = el;
                        }}
                        type="button"
                        onMouseEnter={() => setActiveIndex(currentIdx)}
                        onClick={item.onSelect}
                        className={`w-full text-left px-2 py-1.5 rounded-md flex justify-between items-center transition-colors ${
                          isHighlighted ? 'bg-slatehover ring-1 ring-tealcore/60' : 'hover:bg-slatehover'
                        } ${item.textClass}`}
                      >
                        <span>{item.label}</span>
                        <span className={`font-mono text-mono-sm ${item.metaClass}`}>{item.meta}</span>
                      </button>
                    );
                  })}
                </div>
              );
            })
          )}
        </div>
        <div className="px-4 py-2 bg-slatecard border-t border-hairline flex items-center justify-between font-mono text-mono-sm text-inkmuted">
          <span>↑↓ Navigate · ↵ Open</span>
          <span>Esc Close</span>
        </div>
      </div>
    </div>
  );
}
