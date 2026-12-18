import { OverviewStage } from './OverviewStage';
import { DataStage } from './DataStage';
import { AttributeStage } from './AttributeStage';
import { DetectStage } from './DetectStage';
import { ConsolidateStage } from './ConsolidateStage';
import { EvaluateStage } from './EvaluateStage';
import { LimitsStage } from './LimitsStage';
import { RUN_META } from '../data/pipelineData';

/**
 * Plug-and-play stage registry.
 * Add, remove, or reorder stages here; the Pipeline Spine,
 * Command Palette, Guided Tour, and Stage Renderer all read from this list.
 */
export const STAGE_REGISTRY = [
  {
    key: 'overview',
    label: 'Overview',
    title: 'Overview — Retrospective Pipeline',
    icon: 'dashboard',
    tooltip: `Overview · ${RUN_META.accountsIndexed} accts`,
    pct: '0%',
    desc: `Retrospective pipeline overview tracking ${RUN_META.accountsIndexed} accounts and ${RUN_META.completedTxCount} transactions.`,
    component: OverviewStage,
  },
  {
    key: 'data',
    label: 'Data',
    title: 'Data — Pipeline & Run Validation',
    icon: 'database',
    tooltip: `Data · ${RUN_META.excludedCount} excl · ${RUN_META.quarantinedCount} quar`,
    pct: '16.6%',
    desc: `Validate Parquet schema, enforce single currency, route ${RUN_META.reversalLedgerCount} reversals, and track ${RUN_META.tieGroupCount} tie-groups.`,
    component: DataStage,
  },
  {
    key: 'attribute',
    label: 'Attribute',
    title: 'Attribute — Money Trace',
    icon: 'account_tree',
    tooltip: `Attribute · ${RUN_META.driftLabel}`,
    pct: '33.3%',
    desc: `Reconstruct fund flow with exact FIFO lot attribution (${RUN_META.driftLabel}, ${RUN_META.compactedShareLabel}).`,
    component: AttributeStage,
  },
  {
    key: 'detect',
    label: 'Detect',
    title: 'Detect — Network Investigation',
    icon: 'radar',
    tooltip: `Detect · ${RUN_META.rawFindingsCount} findings`,
    pct: '50%',
    desc: 'Run six time-respecting structure detectors and compute bounded directional exposure.',
    component: DetectStage,
  },
  {
    key: 'consolidate',
    label: 'Consolidate',
    title: 'Consolidate — Alert Queue',
    icon: 'workspaces',
    tooltip: `Consolidate · ${RUN_META.consolidatedAlertsCount} alerts`,
    pct: '66.6%',
    desc: `Merge ${RUN_META.rawFindingsCount} findings into ${RUN_META.consolidatedAlertsCount} ranked alerts while excluding ${RUN_META.excludedHubsCount} hubs.`,
    component: ConsolidateStage,
  },
  {
    key: 'evaluate',
    label: 'Evaluate',
    title: 'Evaluate — Per-Typology & Ablation',
    icon: 'fact_check',
    tooltip: 'Evaluate · Per-typology',
    pct: '83.3%',
    desc: 'Join ground truth only at evaluation for per-typology metrics, 4-arm ablation, and IBM HI-Small.',
    component: EvaluateStage,
  },
  {
    key: 'limits',
    label: 'Limits',
    title: 'Limits — Known Limits & Scope',
    icon: 'info',
    tooltip: 'Limits · Scope v1.0',
    pct: '100%',
    desc: 'Document analytical boundaries, FIFO assumptions, and retrospective window scope.',
    component: LimitsStage,
  },
];
