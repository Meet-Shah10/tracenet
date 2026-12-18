import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { STAGE_REGISTRY } from '../stages/registry';
import { CONSOLIDATED_ALERTS, PRIMARY_ALERT } from '../data/pipelineData';

const WorkbenchContext = createContext(null);

export function WorkbenchProvider({ children, defaultStage = 'overview' }) {
  const [activeStageKey, setActiveStageKey] = useState(defaultStage);
  const [visitedStages, setVisitedStages] = useState(() => new Set([defaultStage]));
  const [selectedAlertId, setSelectedAlertId] = useState(PRIMARY_ALERT.id);
  const [selectedTarget, setSelectedTarget] = useState(
    `Alert ${PRIMARY_ALERT.id} (${PRIMARY_ALERT.anchor_account})`
  );
  const [caseTrail, setCaseTrail] = useState(() => {
    const startStage = STAGE_REGISTRY.find((s) => s.key === defaultStage) || STAGE_REGISTRY[0];
    return [{ id: `stage:${startStage.key}`, label: startStage.label, stage: startStage.key }];
  });
  const [isSpineCollapsed, setIsSpineCollapsed] = useState(false);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);
  const [tourActive, setTourActive] = useState(false);
  const [tourIdx, setTourIdx] = useState(0);
  const [timezone, setTimezone] = useState('UTC');
  const [theme, setTheme] = useState('light');

  const selectedAlert = useMemo(
    () => CONSOLIDATED_ALERTS.find((a) => a.id === selectedAlertId) || CONSOLIDATED_ALERTS[0],
    [selectedAlertId]
  );

  const activeStageIndex = useMemo(() => {
    const idx = STAGE_REGISTRY.findIndex((s) => s.key === activeStageKey);
    return idx === -1 ? 0 : idx;
  }, [activeStageKey]);

  const activeStage = STAGE_REGISTRY[activeStageIndex] || STAGE_REGISTRY[0];

  const pushTrailItem = useCallback((item) => {
    setCaseTrail((prev) => {
      const filtered = prev.filter((entry) => entry.id !== item.id);
      return [...filtered, item].slice(-5);
    });
  }, []);

  const navigateStage = useCallback(
    (stageKey) => {
      const stageObj = STAGE_REGISTRY.find((s) => s.key === stageKey);
      if (!stageObj) return;
      setActiveStageKey(stageKey);
      setVisitedStages((prev) => {
        if (prev.has(stageKey)) return prev;
        const next = new Set(prev);
        next.add(stageKey);
        return next;
      });
      pushTrailItem({ id: `stage:${stageKey}`, label: stageObj.label, stage: stageKey });
    },
    [pushTrailItem]
  );

  const selectAlert = useCallback(
    (alertId, customTargetLabel) => {
      const alert = CONSOLIDATED_ALERTS.find((a) => a.id === alertId);
      if (!alert) return;
      setSelectedAlertId(alert.id);
      setSelectedTarget(customTargetLabel || `Alert ${alert.id} (${alert.anchorAccount})`);
      pushTrailItem({
        id: `alert:${alert.id}`,
        label: `Alert ${alert.id}`,
        stage: 'detect',
        alertId: alert.id,
      });
    },
    [pushTrailItem]
  );

  const openRadialMenu = useCallback(
    (label, alertId) => {
      setSelectedTarget(label);
      if (alertId) {
        setSelectedAlertId(alertId);
        pushTrailItem({
          id: `alert:${alertId}`,
          label: `Alert ${alertId}`,
          stage: 'detect',
          alertId,
        });
      } else {
        pushTrailItem({
          id: `target:${label}`,
          label,
          stage: 'detect',
          alertId: selectedAlertId,
        });
      }
    },
    [pushTrailItem, selectedAlertId]
  );

  const openCommandPalette = useCallback(() => {
    setIsCommandPaletteOpen(true);
  }, []);

  const closeCommandPalette = useCallback(() => {
    setIsCommandPaletteOpen(false);
  }, []);

  const startGuidedTour = useCallback(() => {
    setTourIdx(0);
    setTourActive(true);
    if (STAGE_REGISTRY[0]) {
      navigateStage(STAGE_REGISTRY[0].key);
    }
  }, [navigateStage]);

  const nextTourStep = useCallback(() => {
    if (tourIdx < STAGE_REGISTRY.length - 1) {
      const nextIdx = tourIdx + 1;
      setTourIdx(nextIdx);
      navigateStage(STAGE_REGISTRY[nextIdx].key);
    } else {
      setTourActive(false);
    }
  }, [tourIdx, navigateStage]);

  const prevTourStep = useCallback(() => {
    if (tourIdx > 0) {
      const prevIdx = tourIdx - 1;
      setTourIdx(prevIdx);
      navigateStage(STAGE_REGISTRY[prevIdx].key);
    }
  }, [tourIdx, navigateStage]);

  const exitGuidedTour = useCallback(() => {
    setTourActive(false);
  }, []);

  const toggleTimezone = useCallback(() => {
    setTimezone((tz) => (tz === 'UTC' ? 'IST' : 'UTC'));
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsCommandPaletteOpen((open) => !open);
      } else if (e.key === 'Escape') {
        setIsCommandPaletteOpen(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, []);

  const value = useMemo(
    () => ({
      stages: STAGE_REGISTRY,
      activeStageKey,
      activeStageIndex,
      activeStage,
      visitedStages,
      selectedAlertId,
      selectedAlert,
      selectedTarget,
      caseTrail,
      isSpineCollapsed,
      isCommandPaletteOpen,
      tourActive,
      tourIdx,
      timezone,
      theme,
      navigateStage,
      selectAlert,
      openRadialMenu,
      setIsSpineCollapsed,
      openCommandPalette,
      closeCommandPalette,
      startGuidedTour,
      nextTourStep,
      prevTourStep,
      exitGuidedTour,
      toggleTimezone,
      toggleTheme,
    }),
    [
      activeStageKey,
      activeStageIndex,
      activeStage,
      visitedStages,
      selectedAlertId,
      selectedAlert,
      selectedTarget,
      caseTrail,
      isSpineCollapsed,
      isCommandPaletteOpen,
      tourActive,
      tourIdx,
      timezone,
      theme,
      navigateStage,
      selectAlert,
      openRadialMenu,
      openCommandPalette,
      closeCommandPalette,
      startGuidedTour,
      nextTourStep,
      prevTourStep,
      exitGuidedTour,
      toggleTimezone,
      toggleTheme,
    ]
  );

  return <WorkbenchContext.Provider value={value}>{children}</WorkbenchContext.Provider>;
}

export function useWorkbench() {
  const ctx = useContext(WorkbenchContext);
  if (!ctx) {
    throw new Error('useWorkbench must be used within a WorkbenchProvider');
  }
  return ctx;
}
