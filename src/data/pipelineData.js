import fixture from './contractV1Fixture.json';

export const CONTRACT_FIXTURE = fixture;

const formatNumber = (n) => n.toLocaleString('en-US');

const excludedCount = fixture.data.groups
  .find((g) => g.group === 'Excluded')
  .items.reduce((sum, item) => sum + item.rows, 0);

const deduplicatedCount = fixture.data.groups
  .find((g) => g.group === 'Deduplicated')
  .items.reduce((sum, item) => sum + item.rows, 0);

const quarantinedCount = fixture.data.groups
  .find((g) => g.group === 'Quarantined')
  .items.reduce((sum, item) => sum + item.rows, 0);

export const RUN_META = {
  contractVersion: fixture.contract_version,
  currency: fixture.currency,
  timeWindow: fixture.time_window,
  modeTags: fixture.mode_tags,
  heroTagline: fixture.overview.hero_tagline,
  completedTxCount: formatNumber(fixture.overview.completed_tx),
  excludedCount,
  deduplicatedCount,
  quarantinedCount,
  reversalLedgerCount: fixture.data.reversal_ledger_count,
  tieGroupCount: fixture.data.tie_group_count,
  accountsIndexed: formatNumber(fixture.overview.accounts_indexed),
  driftLabel: `${fixture.overview.drift_paise} paise drift`,
  compactedShareLabel: `${fixture.overview.compacted_share_pct}% compacted share`,
  consolidatedAlertsCount: String(fixture.overview.consolidated_alerts_count),
  rawFindingsCount: String(fixture.overview.raw_findings_count),
  excludedHubsCount: String(fixture.overview.excluded_hubs_count),
};

export const OVERVIEW_METRICS = [
  { label: 'Accounts Indexed', value: RUN_META.accountsIndexed, numericValue: fixture.overview.accounts_indexed, valueColor: 'text-ink' },
  { label: 'FIFO Conservation', value: RUN_META.driftLabel, numericValue: fixture.overview.drift_paise, suffix: ' paise drift', valueColor: 'text-emeraldtext' },
  { label: 'Compacted Share', value: `${fixture.overview.compacted_share_pct}%`, numericValue: fixture.overview.compacted_share_pct, decimals: 1, suffix: '%', valueColor: 'text-tealtext' },
  { label: 'Consolidated Alerts', value: RUN_META.consolidatedAlertsCount, numericValue: fixture.overview.consolidated_alerts_count, valueColor: 'text-ambertext' },
];

export const STAGE_HEALTH_CARDS = [
  {
    stageKey: 'data',
    title: '2. Data',
    status: 'Validated',
    statusColor: 'text-emeraldtext',
    subtitle: `${excludedCount} excluded · ${deduplicatedCount} dedup · ${quarantinedCount} quarantined`,
  },
  {
    stageKey: 'attribute',
    title: '3. Attribute',
    status: RUN_META.driftLabel,
    statusColor: 'text-emeraldtext',
    subtitle: `Minor-unit lots · ${RUN_META.compactedShareLabel}`,
  },
  {
    stageKey: 'detect',
    title: '4. Detect',
    status: `${RUN_META.rawFindingsCount} findings`,
    statusColor: 'text-risk2',
    subtitle: '6 detectors + bounded exposure (λ=0.40)',
  },
  {
    stageKey: 'consolidate',
    title: '5. Consolidate',
    status: `${RUN_META.consolidatedAlertsCount} alerts`,
    statusColor: 'text-risk5',
    subtitle: `One alert per network · ${RUN_META.excludedHubsCount} hubs excluded`,
  },
  {
    stageKey: 'evaluate',
    title: '6. Evaluate',
    status: 'Per-typology',
    statusColor: 'text-emeraldtext',
    subtitle: '4-arm ablation · Sample data & IBM HI-Small',
  },
  {
    stageKey: 'limits',
    title: '7. Limits',
    status: 'Scope v1.0',
    statusColor: 'text-infocore',
    subtitle: 'Claim statement & bounded-search limits',
  },
];

export const DETECTOR_BREAKDOWN = fixture.detectors.map((d) => ({
  key: d.key,
  label: d.label,
  count: d.findings,
  pct: d.pct,
  textClass: d.text_class,
  barClass: d.bar_class,
}));

export const DATA_METRICS = [
  { label: 'Completed Ingested', value: `${formatNumber(fixture.data.completed_ingested)} tx`, valueColor: 'text-ink' },
  { label: 'Reversal Ledger', value: `${fixture.data.reversal_ledger_count} linked reversals`, valueColor: 'text-tealtext' },
  { label: 'Tie-Group Count', value: `${fixture.data.tie_group_count} tie-groups`, valueColor: 'text-ambertext' },
  { label: 'Dense Index Range', value: fixture.data.dense_index_range, valueColor: 'text-inkmuted' },
];

export const DATA_LIFECYCLE_GROUPS = fixture.data.groups;
export const INGESTION_GATES = fixture.data.gates;

export const ATTRIBUTE_METRICS = [
  { label: 'Conservation Drift', value: `${fixture.attribution.drift_paise} paise`, valueColor: 'text-emeraldtext' },
  { label: 'Compacted Overflow Lots', value: `${fixture.attribution.compacted_share_pct}%`, valueColor: 'text-tealtext' },
  { label: 'Max Queue Depth / Acct', value: `${fixture.attribution.max_queue_depth} lots`, valueColor: 'text-ink' },
];

export const ATTRIBUTION_EXTRA = {
  activeQueueLots: fixture.attribution.active_queue_lots,
  maxQueueDepth: fixture.attribution.max_queue_depth,
  activeSlices: fixture.attribution.active_slices,
  maxSliceCap: fixture.attribution.max_slice_cap,
  confidenceBadges: fixture.attribution.confidence_badges,
  fifoVsNaiveJoin: fixture.attribution.fifo_vs_naive_join,
};

export const FIFO_TRACE_ROWS = fixture.attribution.trace_rows.map((row) => ({
  timestamp: row.timestamp,
  txId: row.tx_id,
  hop: `${row.from_account} → ${row.to_account}`,
  seed: row.origin_seed,
  amount: row.amount_inr,
  amountShort: row.amount_short,
  holdLabel: row.hold_label,
  confidence: row.confidence,
  isSink: row.is_possible_external_sink,
}));

export const ACTIVE_DETECTORS = fixture.detectors.map((d) => ({
  key: d.key,
  label: d.label,
  value: `${d.findings} findings`,
  valueColor: d.text_class,
}));

export const PRIMARY_ALERT = fixture.alerts[0];

export const CONSOLIDATED_ALERTS = fixture.alerts.map((a) => ({
  id: a.id,
  typology: a.typology,
  accounts: a.accounts,
  txEdges: a.tx_edges,
  netFlow: a.net_flow,
  holdMedian: a.hold_median,
  retention: a.retention,
  cohortCredits: a.cohort_credits,
  dfsBudget: a.dfs_budget,
  truncated: a.truncated,
  primaryReason: a.primary_reason,
  risk: a.risk,
  exposureScore: a.exposure_score,
  priorityScore: a.priority_score,
  mergeUncertain: a.merge_uncertain,
  detectors: a.detectors,
  idColor: a.id_color,
  riskColor: a.risk_color,
  anchorAccount: a.anchor_account,
  childFindings: a.child_findings || [],
  exposure: (a.exposure || []).map((e) => ({
    label: e.label,
    value: e.value,
    pct: e.pct,
    textClass: e.text_class,
    barClass: e.bar_class,
  })),
  reasonCodes: a.reason_codes || [],
}));

export const EVALUATION_DATA = fixture.evaluation;

export const KNOWN_LIMITS = fixture.limits.map((l) => ({
  title: l.title,
  titleColor: l.title_color,
  description: l.description,
}));

export const SEARCHABLE_ENTITIES = fixture.searchable_entities.map((e) => ({
  id: e.id,
  title: e.title,
  meta: e.meta,
  radialLabel: e.radial_label,
  targetStage: e.target_stage,
  textColor: e.text_color,
}));

export function formatTimestamp(utcStr, timezone = 'UTC') {
  if (timezone !== 'IST') return `${utcStr} UTC`;
  const [datePart, timePart] = utcStr.split(' ');
  const [y, m, d] = datePart.split('-').map(Number);
  const [hh, mm, ss] = timePart.split(':').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, hh, mm, ss) + 330 * 60 * 1000);
  const pad = (n) => String(n).padStart(2, '0');
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())} ${pad(dt.getUTCHours())}:${pad(dt.getUTCMinutes())}:${pad(dt.getUTCSeconds())} IST`;
}
