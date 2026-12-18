# Technical Approach: Suspicious Transaction Network Detection

Extracted from CLAUDE.md (sections 18 to 32, with section 5 to 9 context). Where the original spec revised an earlier choice, this document reflects the final version. Review logs and the amendment record (sections 28 to 32) are not reproduced; their accepted fixes are folded in below. The spec is frozen as v1.0 after section 31. Amendment A1 (section 32, external benchmark evaluation) is the one scope change after the freeze.

## 1. Summary

The system finds suspicious networks of accounts and money paths, not suspicious single transactions. It reconstructs fund flow with FIFO lot attribution that carries provenance across hops, runs time-respecting structure detectors on top of that, scores accounts with rule-based reason codes, computes directional exposure separately from behavioural risk, and consolidates overlapping findings into one alert per network. Detection is rule- and graph-based. The only ML component is an unsupervised Isolation Forest used as a supporting candidate route. Planted labels are used for evaluation only.

A small, clear, correct demo is preferred over a large, fragile one. The live demo runs on about 2k accounts and 50k to 100k transactions. Large-set runs (50k to 100k accounts, a few million transactions) are offline scripts.

## 2. Tech stack

| Layer | Choice | Why |
|---|---|---|
| Language and config | Python 3.11, pydantic | Best graph and data ecosystem. Typed config and schema validation, which also powers load-your-own-file and the data contract. |
| Data generation | NumPy, records written straight to Parquet | The graph is built once later, so no extra graph library is needed. Seeded with `numpy.random.default_rng(seed)`. |
| Storage, querying, run store | DuckDB over Parquet | No server, strong windowed SQL, native Parquet. Also holds the `runs` table. |
| Feature transforms | Polars | Fast, parallel rolling-window features. |
| Flow attribution and DFS searches | Plain Python with a global event loop and per-account queues; Numba when profiling demands it | Provenance-carrying attribution is a sequential global pass and the searches are time-respecting DFS. SQL and joins express neither well. |
| Graph analytics | igraph + `leidenalg` | Centrality, clustering and Leiden community detection. |
| Temporal detectors | Custom Python (time-respecting, budgeted DFS) | Library cycle finders ignore time order and amount conservation. |
| Risk propagation | scipy.sparse | Sparse matrix exposure computation. Speed must be benchmarked, not assumed. |
| Anomaly arm | scikit-learn IsolationForest | Label-free supporting baseline and candidate route. |
| Rule baseline | Plain Python / Polars | Non-ML baseline from single-transaction features. |
| Money representation | Integer minor units (paise) | Floats corrupt sums and conservation checks. |
| API | FastAPI | Typed, automatic docs, explicit validation errors and timeouts. |
| Frontend | React + TypeScript + Vite, Cytoscape.js (network), Apache ECharts (timeline, Sankey, charts) | Best investigation UX. Fall back to Streamlit if no team member has frontend experience (open decision). |
| Testing | pytest + hypothesis | A planted-case test and a decoy test per detector; property tests for flow attribution and consolidation. |
| Results | Parquet / JSON evaluation tables, charted by the dashboard | Enough for ablation and sensitivity runs. |
| Packaging | Docker Compose, added last | Reproducible demo, not a detection feature. |

### Engine responsibilities

DuckDB scans Parquet, runs windowed SQL aggregates and stores result tables, the `runs` table and parameter-keyed caches. Polars handles feature transformations. Python and Numba handle flow attribution and the time-respecting searches. igraph handles graph structure, centrality and Leiden. Pick the engine per step by benchmark and avoid converting data between engines without a reason.

**Index rule.** igraph needs contiguous vertex ids, scipy.sparse needs matching row and column indices, and Numba needs integer arrays, while DuckDB and Polars carry string ids. One `accounts` table maps `account_id` to a dense `account_idx` (uint32, 0 to N-1, assigned by sorting `account_id`) immediately after validation. Every downstream array, vertex, matrix row and loop uses `account_idx` only. `account_id` returns only in the FastAPI serialization layer. Isolated accounts keep their index, and every induced subgraph carries a vertex attribute holding the global `account_idx`.

### Deliberately excluded

Neo4j or any graph database (the hard detectors do not fit Cypher and it would duplicate data), PostgreSQL (only for investigator notes as a stretch), NetworkX and NetworKit (redundant next to igraph, and `simple_cycles` ignores time and amounts), PyOD as the main engine (flags merchants and payroll by design, no reason codes), GNNs, diffusion models and CNNs (need labels or assume the wrong data shape), Redis and Celery (avoided by the two-stage design), Kafka, Flink and Raphtory (future work), MLflow (the `runs` table covers reproducibility), multi-currency conversion (mixed currencies are rejected), and LLM summaries (optional stretch; reason codes are deterministic templates and an LLM is never the source of an explanation).

## 3. System architecture

### 3.1 Data flow

```
Generator ──► transactions.parquet ──► Validate / quarantine ──► DuckDB / Parquet
              ground_truth.parquet (separate, evaluation only)         │
                                                                       ▼
                         Global flow attribution with provenance (FIFO live; LIFO offline sensitivity job)
                                                                       │
                          ┌────────────────────────────────────────────┴───┐
                          ▼                                                ▼
                  Features (Polars)                    Graph build (event, collapsed, undirected)
                          │                                                │
                          └──► Candidates: behavioural ∪ structural ∪ anomaly ◄──┘
                                              │
                                              ▼
                       Detectors (cycles, chains, mule, scatter-gather,
                                  structuring, communities)  ──► findings
                                              │
                                              ▼
                                   Base risk + reason codes
                                              │
                                              ▼
                       Exposure propagation (scipy, on demand, bounded)
                                              │
                                              ▼
                       Alert consolidation ──► ranked alerts (child findings kept)
                                              │
                                              ▼
                                  FastAPI ──► Dashboard      (every stage tagged with run_id)
                                              │
                                              ▼
                       Evaluation (joins ground_truth here only)
```

Detection code never imports ground truth. It joins only at the evaluation stage.

### 3.2 Two-stage execution

The expensive stage (attribution, features, detectors, communities, consolidation) depends on the time window and per-typology parameters. It is precomputed and cached by parameter set, with each cached result stored as a `run_id`. A small grid of time windows is precomputed for the live sensitivity demo. Changing the time window is an expensive change, not a slider.

The cheap stage (base score, exposure propagation, flag threshold) runs live in the API from cached results. The API returns a clear "configuration not cached" response for parameter sets that were not precomputed.

### 3.3 Live vs offline tiers

| Capability | Live demo (interactive) | Offline script (writes Parquet/JSON keyed by `run_id`) |
|---|---|---|
| Dataset size | About 2k accounts, 50k to 100k transactions | 50k to 100k accounts, a few million transactions |
| Flow attribution | FIFO | LIFO per `run_id`; pro-rata is stretch |
| Detectors | All six, unfiltered structural route | Same code, gated candidate route; runtime per stage |
| Community flagging | Matched baselines plus analytical density expectation | Optional Monte Carlo rewiring check (stretch) |
| Evaluation | Ablation, decoy check, alert-level metrics | IBM AMLworld benchmark evaluation (section 5.4), degradation curves, held-out configs, gated-vs-ungated, scaling chart |

The live API never loads the large set. A missing offline table shows "not computed", never an empty chart or a fabricated value. FIFO and all six detectors stay live. Cut order if time runs short, first cut first: pro-rata attribution, time-aware community null, Monte Carlo rewiring check, Benjamini-Hochberg over community scores, million-row scaling chart, LIFO sensitivity job, then ego-network depth control, notes and export.

### 3.4 Graph model

Three views are built from the same transactions and kept strictly separate.

| View | Direction | Responsibility |
|---|---|---|
| Directed event graph | Directed, time-stamped, per transaction | Temporal ordering, flow attribution, tracing, all time-respecting searches, directional exposure |
| Directed collapsed graph | Directed, per ordered account pair | Structural relationships and aggregate activity (volume, count, mean gap). Never used to judge sequences. |
| Undirected weighted graph | Undirected, derived from the collapsed graph | Leiden community detection only |

Exposure, propagation, attribution and every detector read only the directed views. Dead-end accounts are marked as possible real sinks using `counterparty_scope`, not treated as proof of anything.

### 3.5 Run management

Every execution is a run with a `run_id` in a DuckDB `runs` table. It stores dataset id and schema version, generator seed, detector configuration, attribution method, time window, search-budget settings, software version, enabled pass-2 refinements (section 3.7), execution timestamp, runtime per stage and result identifiers. Evaluation runs also store the generator config used. Every result, finding and alert carries its `run_id`, and every search result records whether it was truncated (`search_complete`, `expansions_used`, `budget`, `truncation_reason`).

### 3.6 Build order

1. Generator, data contract, validation, dense node index, ground truth, the IBM AMLworld adapter (column mapping to the contract) and the `eval_protocol` file with the rules of section 5.4, committed before any IBM result or label is viewed. Lifecycle rows start minimal (one refund, one forwarded-then-reversed case, one duplicate, one pending, one failed) and grow later.
2. Global flow attribution with provenance at pass-1 level, with unit and property tests. Run the benchmark now: one FIFO pass over 100k transactions including provenance fragmentation, reporting time and peak memory.
3. Freeze the API response models (pydantic) for alerts, findings, account explanation, trace and timeline, and serve fixture JSON from FastAPI so the frontend develops in parallel. Settle React versus Streamlit before this step.
4. Features, candidate routes, the six detectors, scoring, exposure and consolidation at pass-1 level, running the evaluation script after each detector lands.
5. Evaluation completion and run management.
6. Dashboard with three essential views first (prioritised queue, interactive network view, timeline with explanation and evidence), switched from fixtures to real results.
7. Pass-2 refinements (section 3.7), in the order listed there, as time allows.
8. Docker last.

### 3.7 Implementation tiers for the custom algorithms

Tie-group allocation, slice compaction, the reversal ledger and component-level consolidation are custom stateful algorithms. The designs in section 4 stay as written. This table says what to build first. No pass-2 item starts until its pass-1 level works and passes its tests, and tests for pass-2 items are written early and marked expected-fail until the refinement lands.

| Mechanism | Pass 1 (build first) | Pass 2 (add if time, cut in this order) |
|---|---|---|
| Tie groups | Aggregate demand, consume pre-timestamp lots once, contiguous cut in (destination `account_idx`, `amount_minor`, `transaction_id`) order | Mirror-order rerun and the `tie_sensitive` flag |
| Compaction | Level 1 lossless merge and Level 3 `residual`, so limits hold, totals are conserved and `compacted_share` is reported | Level 2 lossy smallest-first merge |
| Reversals | Restore outstanding lots by `direct_tx_id`, record the memo adjustment, net settled flow, `reversal_uncertain` on findings using adjusted slices | Per-slice `reversal_adjusted` marking and descendant inheritance for partial reversals |
| Consolidation | Shared-transaction and overlap-coefficient links with hub exclusion, temporal compatibility, span cap, connected components, child findings | Flow-continuity check through slices, bridge materiality, one-decision-per-pair memory, `related_alerts` |
| Generator lifecycle rows | One case each, as in build step 1 | Full lifecycle coverage across scenarios |

The pass-2 items are cut immediately after pro-rata attribution if time runs short, and the blind injector (section 5.2) is cut right after them. Every run records which pass-2 refinements were enabled, so a result is never attributed to a mechanism that was off.

## 4. Approach and methodology

### 4.1 Detection principle

Behavioural features nominate suspects and structural searches confirm them. An account needs speed, conserved value and a suspicious structure together to rank high. A single signal (a hub, a cycle, fast movement) is not enough. That combination separates mules from merchants and payroll accounts.

### 4.2 Pipeline

1. Validate and normalise input, then run global flow attribution.
2. Compute account features.
3. Generate candidates from three routes and take their union.
4. Run the structure detectors, each with its own window and retention bounds.
5. Score accounts with weighted rules and reason codes.
6. Compute exposure separately from base risk.
7. Consolidate overlapping findings into alerts and rank them.

### 4.3 Data contract and lifecycle

The canonical input schema is versioned and doubles as the user-supplied file format: `transaction_id`, `source_account`, `destination_account`, `amount_minor` (integer paise), `currency` (single currency, mixed rejected), `timestamp` (UTC), `status` (completed, pending, failed, reversed), `transaction_type` (transfer, refund, reversal, other), optional `original_transaction_id`, optional `sequence_no`, optional `channel`, and `counterparty_scope` (internal or external).

Only completed transactions enter the graph. Pending and failed are excluded. Duplicate ids are deduplicated, and conflicting duplicates are quarantined. Linked reversals and refunds are never processed as ordinary transfers, so they cannot form cycles. Unlinked same-amount returns are treated as independent transfers and scored by the cycle signals (a stated limitation). Malformed timestamps, negative amounts, missing ids and dangling references are quarantined and counted, never silently dropped. UTC is canonical. Equal timestamps are ordered by `transaction_id` for reproducibility only.

Account history status (`new_zero`, `known_opening`, `history_unavailable`, `inconsistent`) determines what an unattributed outflow means. Unattributed flow contributes nothing to risk on its own.

### 4.4 Flow attribution with provenance

Money is fungible, so attribution is an explicit, reproducible FIFO assumption, never proof of the true money trail. A single global pass processes all events in `(timestamp, transaction_id)` order with a FIFO queue of lots per account. It cannot run per account because provenance moves between accounts.

**Data model.** A lot is an inflow held in an account queue with its arrival time, remaining amount, provenance slices and `direct_tx_id`, the transaction that placed the lot in that account's queue. Each completed transfer creates exactly one lot at its receiver, so `direct_tx_id` is unique per lot and distinct from a slice's origin transaction. A slice is `(origin account, origin transaction, amount, parent lot pointer, hop count, hop timestamp)`. Parents are pointers, not copied paths. Provenance depth is capped at the detector hop limit.

**Each outflow** consumes lots oldest-first, creates new lots at the receiver carrying those slices with this hop appended, records any shortfall as an explicit `external` slice, and enforces exact integer conservation. Outflows split into rapid-attributed (lots younger than window W), stale-attributed (older lots, not rapid evidence) and unattributed buckets. Expiry changes eligibility, not existence.

**Tie groups.** Events with equal timestamps at the declared resolution are unordered. Outflows in a tie group consume only lots that existed before the group, and inflows of the group create lots only after all outflows are processed. For several outflows of one account in a tie group: aggregate the demand, consume each lot once, order outflows by (destination `account_idx`, `amount_minor`, `transaction_id`), cut the consumed stream contiguously, and rerun in reversed order as a check. If slice composition differs between orders, the group and every finding using it is `tie_sensitive`. A trusted `sequence_no` (config `ordering_trusted`) allows chaining inside a timestamp. Same-instant chaining otherwise exists only as a hypothetical sensitivity run that never feeds headline results.

**Fragmentation limits.** At most 64 slices per transfer and 512 fragments per account queue. Level 1 merges slices from the same parent losslessly. Level 2 merges the smallest slices into a `compacted` slice if limits are still exceeded. Level 3 collapses the queue remainder into one `residual` slice. Totals are preserved at every level. Compaction merges slices inside lots only. A lot is never merged with another lot and always keeps its `direct_tx_id` and arrival time, so reversal lookup and hold time stay exact. Compacted share is reported per run and per finding, and a finding above 10% compacted share is marked `path_uncertain`.

**Reversals.** Behaviour follows a per-source `reversal_semantics` setting (default `recall`). The outstanding part of the original transfer's lot returns to the original sender with its provenance. The lot is found by `direct_tx_id` equal to the original transaction id, never by origin account, and a partly consumed lot contributes its remaining amount. The forwarded part is not restored. It becomes a memo adjustment, and downstream slices are marked `reversal_adjusted` so any finding using them is `reversal_uncertain`. Per reversal, r = restored + adjusted. Adjustments are memo entries and never change lot totals. Net settled flow = gross minus restored, and the adjusted amount is never subtracted again. Downstream calculations (value moved, exposure weights, conservation, cycle return ratio) use net settled flow.

**Hold time** is amount-weighted: H = Σ aᵢ · (t_out − tᵢ) / Σ aᵢ, where tᵢ is the lot's arrival time at the current account, never an upstream time. The median is reported alongside.

**Retention** has two separate definitions. Account balance retention (closing balance over opening balance plus window inflow) is context only. Inflow-cohort retention (share of lots created in the window still unspent at the observation horizon) and cohort pass-through share drive the detector bounds. An account holding 90,000 before the window and receiving 10,000 in it is judged on the 10,000.

**Conservation granularity.** Value conserved is measured against the inflow side of a hop. The check is per slice for 1-to-1 hops and at node-window level for many-to-1, 1-to-many and many-to-many hops. Per-slice checks on smurfed fan-ins would fail by construction.

**Attribution uncertainty.** FIFO is the only live attribution. LIFO runs as an offline sensitivity job per `run_id`, and disagreement is reported as a range. A finding is attribution-sensitive if the range crosses a configurable tolerance. A strictness setting can require evidence to hold under all computed methods. Every multi-hop trace in the UI carries an attribution-confidence badge: `attribution-stable`, or the flags that apply (`tie_sensitive`, `path_uncertain` with the compacted share, `reversal_uncertain`, and `attribution-sensitive` with the LIFO range only when the sensitivity table exists for that run).

### 4.5 Account features

Computed per account and rolling window: inflow-cohort retention and account balance retention, amount-weighted hold time with range, pass-through share, unattributed share (informational, not risk), fan-in and fan-out with unique sender to receiver ratio (only meaningful paired with balanced inflow and outflow, which protects merchants and payroll), burstiness, near-threshold and repeated-amount counts, account age and history status, deviation from own history, structural position (centrality, clustering) and involvement counts (cycles, chains).

### 4.6 Candidate generation

Candidates are the union of three routes: behavioural (retention, velocity, pass-through, burstiness), structural (membership in any cycle, chain, fan-in or fan-out, scatter-gather or flagged community, found without a behavioural pre-filter), and anomaly (Isolation Forest outliers on log-transformed or rank-normalised features). At demo scale the structural searches run over the whole pruned graph, so nothing is filtered out. Filters only gate costly chain expansion on the large set. A gated-vs-ungated experiment on the demo set gives the recall ceiling and measures what gating drops. Recall is measured after every stage (the recall waterfall).

### 4.7 Detectors

Each detector has its own time window and retention bounds, and every result carries truncation fields.

**Circular transactions.** Prune accounts with no inflow or no outflow, then run a time-respecting, depth-limited DFS (3 to 6 hops) with a search budget. Each hop follows the previous one within a per-hop gap and overall window. Value conserved is read from provenance. Scoring uses several independent signals: completion time, return ratio, attributed-flow plausibility, recurrence between participants and legitimate recurring relationship. Each cycle is reported once in canonical form, as evidence and not proof.

**Multi-hop and layering.** Expand forward and backward from seeds under time and retention constraints using provenance-reconstructed paths. Score by value surviving and speed. Group parallel flows that share a downstream route. Retention bounds are configurable and tested out of spec.

**Mule and aggregator.** Many small credits from many unique senders, fast attributed forwarding to a collector, near-zero retention. Identify the collector and the cash-out end.

**Scatter-gather.** One source to k intermediates to one destination in a short window. Split and re-merge amounts must reconcile through provenance. Tolerates one extra legitimate-looking hop.

**Structuring.** Clusters of near-threshold amounts converging on one account, with a configurable threshold (demo default INR 10,00,000, synthetic and to be checked against current rules before real use). Threshold-free signals include repeated amounts, timing clustering, common destination and deviation from own history. A coordinated variant covers multiple accounts converging on shared or multiple collectors. Output is "coordinated pattern", never "same owner".

**Community detection.** Leiden on the weighted undirected graph at more than one resolution, with hub edges down-weighted and not removed. Leiden is a macro-region partitioner only and does not own star-shaped networks, which belong to the mule and scatter-gather detectors. Minimum community size is 8 accounts. Flagging compares density and velocity against size- and activity-matched baseline communities from the same partition, reported as a percentile within the bin, with an analytical configuration-model density expectation as a reference. Scores are descriptive and not significance tests. Graph-wide Monte Carlo rewiring is excluded from the live path because it has a partition-matching problem, is the wrong null for clustered commerce, and is the null that Leiden already optimises against.

### 4.8 Base risk and reason codes

Weighted rules combine features and detector findings, with cycle and chain membership as strong evidence. Weights are hand-set starting points exposed as parameters. Every rule that fires adds a templated reason code filled with real numbers, for example "96% of inflow forwarded rapidly; median hold 4 min; in 2 time-ordered cycles". Context adjustments (merchant, payroll, processor) down-weight matching accounts when attributes are available, and evaluation also runs without them. A flagged account keeps its base risk as a floor.

### 4.9 Exposure (risk propagation)

Exposure is separate from base risk, directional, proportional and bounded. Fields are `outflow_exposure` (the account sent funds to flagged accounts) and `inflow_exposure` (it received funds from flagged accounts). Neither name asserts a role, and the UI shows exposure as exposure, never as guilt.

For account v over window [t0, t1], each completed transfer e gets weight ω_e = a_e · 0.5^((t1 − t_e) / h), with a_e the net settled amount and h the half-life (default 7 days). With flagged set F, counterparty base risk r_j (0 if not flagged), damping κ_j (default 0.5 for known commercial or intermediary counterparties, otherwise 1) and strength λ (default 0.4):

```
E_dir^(k)(v) = λ · Σ_e ω_e · κ_j · ρ_k(j)  /  Σ_e ω_e        (0 if denominator is 0)
ρ_k(j) = r_j if j in F, else E_dir^(k-1)(j)    (same direction only)
E_dir^(0) = 0;  depth D = 1 by default, at most 2
```

Config validation accepts only D = 1 or D = 2, so depth is a two-value setting and never a free integer. Properties that are tested: 0 ≤ E ≤ λ at every depth, monotone in depth, no echo (fixed iteration count, flagged accounts feed base risk only, so cycles cannot amplify), and indirect exposure bounded by λ². Each iteration reads only the previous snapshot, so processing order cannot matter. The recurrence is relationship-level and not time-respecting (stated limitation). Propagated risk alone never flags an account.

### 4.10 Alert consolidation

Each detector emits findings with account and transaction sets. Findings link if they share transactions, or share at least two non-hub accounts that make up at least 0.5 of the smaller finding's accounts (overlap coefficient). High-degree and commercial or intermediary accounts never link findings on their own. Account-overlap links also require temporal compatibility (intervals within gap G) and flow continuity (attributed value actually flowed between the findings through a shared non-hub account).

Links apply one at a time in a fixed order: shared-transaction links first, then bridge value descending, overlap coefficient descending, finding id. A link between two components is accepted only if the linking pair passes the checks, the merged span stays within 4 times G, and bridge value is at least β (default 0.2) of the smaller component's value. One decision is made per component pair and rejections are final for the run. Blocked links become `related_alerts` references. Compacted and `residual` slices are not path evidence and never count toward bridge value, so compaction can never create a merge. When a rejected merge would have passed with the compacted amounts at the shared account included (`compacted_bridge_amount`, an upper bound used only for this flag), the pair stays split and both alerts carry `merge_uncertain_compaction`. The count of such pairs is reported per run. Connected components of accepted links form alerts, with each detector's evidence kept as expandable child findings. Community findings attach as context and never trigger merges. Alerts above a size limit display as a region with separately ranked sub-alerts.

Required acceptance tests: a planted 15-account ring with six cycles, twelve chains, a fan-in cluster and a flagged community yields one alert; two networks sharing only a legitimate hub yield two alerts; a chain whose ends are far apart in time does not collapse past the span cap; and two networks joined by a small flow (under 5% of the smaller network's value) stay as two alerts. A fifth test pushes a fan-in hub past a deliberately lowered fragment limit and expects separate alerts flagged `merge_uncertain_compaction`, not a silent split.

### 4.11 Role of ML

Rules and graph algorithms do the detection. Isolation Forest is the only ML, unsupervised, used as a candidate route, a supporting ablation arm and optionally a small additive term. Supervised models (XGBoost, LightGBM) are excluded from the ablation because they need planted labels. An optional LightGBM upper bound may be trained on one seed and tested on a different seed and parameters, labelled as a reference ceiling and not part of the product. Time-aware GNNs are future work.

## 5. Test data and evaluation design

### 5.1 Synthetic data

The generator is seeded and config-driven. Background activity uses heavy-tailed rates (Zipf or lognormal, preferential attachment), stochastic block model clusters, hour-of-day Poisson intensity with paydays and month-start bills, and lognormal amounts per account type. One injector per scenario shares a single interface, and robustness variants are parameters on the same injectors.

Planted typologies are fan-in mule networks, layering chains, circular round-trips, scatter-gather and structuring (including a coordinated variant). Decoys include a busy merchant, a payroll account, a processor with genuine fast pass-through, a family group, a slow supply chain, and harder cases (a processor overlapping an aggregator, legitimate cycles, fixed common amounts). Lifecycle rows (refunds, reversals, pending, failed, duplicates) are generated so data-quality paths are tested. Output is two files, `transactions` and `ground_truth`, with opaque shuffled account ids.

### 5.2 Anti-circularity

Generator and detector configs are separate files. Typology parameters are sampled from wider ranges than detector defaults, including out-of-spec variants. Whole generator configs and typology combinations are held out. A second team member writes one blind injector from a one-paragraph description without reading detector code, and its recall is reported separately. Headline numbers are out-of-spec and held-out results as degradation curves. In-spec results are a smoke test only. The external IBM evaluation (section 5.4) is the stronger answer to the self-grading objection, so the blind injector becomes a cut candidate once it is in place.

### 5.3 Evaluation

Results are reported per typology at account, transaction, network, ranking and alert level, never as one blended number. The matching protocol lives in a versioned `eval_protocol` file committed before any result is viewed. On the IBM benchmark the same file also carries the rules of section 5.4.

| Tier | Definition |
|---|---|
| L0 touched | At least one planted account in the alert |
| L1 anchor found | Collector or central intermediary present |
| L2 network match (primary true positive) | Account recall at least 0.6, purity at least 0.5, all anchors found, path recovery at least 0.5 |
| L3 strong match | 0.9, 0.8 and path recovery 0.8 |

Each planted network gets one primary alert. Further alerts touching it are duplicates, and an alert spanning two planted networks counts as an over-merge for all but one. Findings match planted structures of the same typology at transaction-set Jaccard of at least 0.5.

Additional reporting: false-positive alerts per 1,000 legitimate accounts, the recall waterfall (full dataset, pruning, candidate routes, detectors, consolidated alerts), the four-arm ablation (rule baseline, plus temporal flow features, plus graph structure and communities, plus exposure propagation, with the false-positive cost of propagation), decoy check with and without merchant and processor flags, community validation on region-shaped typologies only, LIFO attribution sensitivity, sensitivity to time window and thresholds, runtime per stage per data size, and an attribution comparison of a naive temporal join against FIFO provenance (path-transaction recovery and false-path rate on planted chains and cycles, reported separately from the ablation and never averaged into other numbers).

### 5.4 External benchmark evaluation (amendment A1)

IBM AMLworld synthetic data is the main evaluation, with HI-Small as the main set and LI-Small as the secondary set, run in the offline tier. The generator stays for the live demo, the decoy check, lifecycle rows, structuring and the blind injector. Every reported number names its dataset. The rules below go into the `eval_protocol` file before any IBM result or label is viewed. The adapter's column mapping and the dataset's published split must be confirmed from the dataset documentation before the protocol is committed.

- **Pattern mapping.** IBM models eight patterns: fan-out, fan-in, gather-scatter, scatter-gather, simple cycle, random, bipartite and stack. Each gets exactly one protocol entry, a named detector or `out of scope`. Cycle maps to the circular detector, fan-in to the mule and aggregator detector, scatter-gather to the scatter-gather detector. Fan-out and gather-scatter have no dedicated detector, so the protocol names the nearest one (for example the layering chain or scatter-gather) or declares them out of scope. Random, bipartite and stack are out of scope. Structuring is not an IBM pattern and stays on the generator. Recall on out-of-scope patterns appears in a separate "not targeted" row, never in the headline and never hidden.
- **Split and tuning.** A temporal split is fixed before any label is viewed. The default is no tuning on IBM data, so every parameter is the hand-set default frozen in the protocol file. An exception must be declared beforehand: named thresholds tuned on the early period only, with an embargo gap at the split at least as long as the longest detector window, and results reported on the later period only.
- **Leakage.** No feature, weight or threshold in the product derives from IBM labels. The pipeline is label-free and detects retrospectively over the whole window, so future context inside that window is legitimate, and the claim is retrospective detection, not early warning. Scores come from the full graph and are reported for test-period transactions. Any supervised or tuned component added later must use strict time cutoffs and no neighbour risk derived from labels.
- **Report order.** Transaction and pattern level first, then network level (L0 to L3), then account level. "Account appears in a laundering row" is a weak label because laundering runs through ordinary accounts, so it is secondary and labelled as such.
- **Transaction-level projection.** A transaction counts as predicted laundering if it belongs to a finding inside a flagged alert. Its score is the highest alert score among the alerts containing it, and 0 otherwise. The protocol defines this once. Metrics are minority-class precision, recall, F1 and PR-AUC.
- **Comparability.** Only transaction-level metrics on the dataset's published split compare to the literature, and only after the split is confirmed. If it cannot be replicated exactly, the numbers are reported as not comparable. L0 to L3 and alert-level numbers have no published counterpart, and the report says so.
- **Wording.** Call it a synthetic benchmark, never real-world data.

No supervised model is added to the evaluation, so the label-free design of section 4.11 stands. The IBM adapter's handling of currencies, the cost of the offline run at several million rows, and tie-group handling at minute resolution are not covered by this amendment and need their own decisions during implementation.

## 6. Engineering rules

Amounts are integer minor units, timestamps are UTC, and money is never summed across currencies. Attribution is deterministic and the row-shuffle test must pass. Events with the same timestamp are unordered. Provenance is never silently dropped. Directional logic reads only directed views. Unattributed flow is a data-completeness fact, not risk evidence. No single high-degree or commercial account merges findings. Detector parameters are never tuned to generator ranges. Every detector ships with configurable parameters, a plain-language reason code, and tests against a planted case and a decoy. Every engine works on `account_idx`, and `account_id` appears only at ingestion and API serialization.

## 7. Known limits

Flow attribution and provenance are analytical reconstructions under FIFO, not evidence of real fund ownership. Cycles, chains, communities and coordinated patterns are evidence for review, not proof. Closed-world data makes cash-outs and other-bank transfers look like dead ends. Some decoys (notably a processor overlapping an aggregator) stay indistinguishable without KYC or merchant context. Low-and-slow schemes escape fixed windows. Searches are depth- and budget-bounded, with truncation reported in the result schema. Same-timestamp events carry no order, so a genuine instantaneous forward can be missed. Compaction loses path detail under heavy fragmentation, and `path_uncertain` marks where. Depth-2 exposure is not time-respecting and can overstate. Reversal handling depends on assumed source semantics. Hand-set weights, β, span caps and match tiers are starting points fixed in the protocol file before results are viewed. Large-set results are offline and gated only, so they carry lower confidence. The demo is single-currency, and late-arriving data requires a re-run. Compacted flow never merges alerts, so heavy fragmentation can leave one network as several alerts, flagged `merge_uncertain_compaction` and not resolved. Pass-1 builds omit some refinements (section 3.7), so a run without Level 2 compaction loses more path detail and one without the mirror check cannot flag `tie_sensitive`. Each run records which refinements were enabled. The IBM benchmark is synthetic too, so it removes the self-grading objection but does not validate real-world performance. Alert-level and L0 to L3 numbers have no published counterpart, and out-of-scope IBM patterns are reported separately as not targeted, with low recall expected.

**Claim to make:** the system demonstrates explainable detection of predefined suspicious transaction-network patterns in synthetic data, on our own generator and on the IBM AMLworld synthetic benchmark. Detection is retrospective over a time window, not early warning. Real-world performance requires validation against appropriately governed financial datasets and investigator feedback.
