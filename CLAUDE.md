# CLAUDE.md: Suspicious Transaction Network Detection

Hackathon project. This file holds the ideas, features and design decisions. The revised tech stack, methodology, detection design, evaluation, run management, edge-case register and decision log (the reasons behind each choice) are in sections 18 to 27. Section 28 records an external review of this spec: which criticisms were accepted, which were defended, and the reasoning for each. Section 29 records a second review round (attribution correctness, graph views, retention cohorts, alert merging, network matching). Section 30 records a third review round (tie-group allocation, reversal ledger, component-level alert acceptance, exposure recurrence). Section 31 records a fourth review round (build-time scope, lot identity, compaction versus bridge value, depth validation, demo visibility, build order) and freezes the spec as v1.0: after section 31, changes come only from defects found while implementing. Section 32 records amendment A1 (external benchmark evaluation), the one scope change after the freeze.

## 1. Problem in one paragraph

Laundering is organised so that every single transfer looks normal. The signal is in the structure and the timing: who connects to whom, how fast money moves, and whether it returns. We build a system that finds suspicious **networks** (accounts and money paths), not suspicious individual transactions, and gives an investigator an explanation for every alert.

## 2. Guiding principles

1. **Network over row.** Any detector that only looks at one transaction in isolation is a baseline, not the product.
2. **Time matters as much as structure.** Money that moves quickly and keeps its value is the signal. A structure alone (a hub, a cycle) is not enough.
3. **Every alert is explainable.** Human-readable reason codes, never a bare score.
4. **No labels are assumed in the real world.** Detection is rule- and anomaly-based. Planted labels are used for evaluation only, never for training what we then test on.
5. **Decoys are part of the product.** Handling legitimate high-velocity accounts (merchants, payroll, processors) is shown, not just mentioned.
6. **Everything is configurable and reproducible.** Time windows and thresholds are parameters; data generation is seeded.
7. **Honest limits.** Document what the system cannot see.

## 3. Behaviours to detect

| Behaviour | What it is | Observable signal |
|---|---|---|
| Mule account | Account used to collect and forward funds | Many small credits, quick forwarding, near-zero retention, often young or low-history |
| Layering | Putting distance between source and destination | Chains of rapid hops, each keeping most of the value (small fee per hop) |
| Circular / round-tripping | Money returns to its origin | Time-ordered cycles of 3–6 hops returning most of the principal |
| Rapid fund movement | Funds do not rest | Short hold time between receiving and sending |
| Smurfing / structuring | Splitting amounts to stay under thresholds | Many amounts just under a reporting threshold converging on one account |
| Scatter-gather / shell hub | Split a large inflow across mules, then reconsolidate | High-betweenness intermediary, diamond or fork-and-merge paths |
| Unusual network structure | Shapes that normal activity does not produce | Dense, fast, tightly connected clusters; hub-and-spoke; long thin chains |

## 4. Test data (most important to get right)

**Background (normal) activity**
- Heavy-tailed connectivity (a few very busy accounts, most quiet), not uniform random.
- Realistic daily rhythm: more activity in daytime, salary on paydays, bills at month start.
- Several natural customer clusters (neighbourhoods / merchant groups) so community detection has real structure to find.
- Amount distributions that differ by account type (small retail spend, larger salary, occasional big purchase).

**Planted laundering typologies (labelled ground truth, kept separate)**
1. **Fan-in mule network**: 15–30 low-history accounts receive small credits and forward 90–98% to one aggregator within about 2 hours.
2. **Layering chain**: linear or branching paths of 4–7 hops, 1–3% lost per hop, short gaps between hops.
3. **Circular round-trip**: cycles of 3–6 accounts returning 85–95% of principal within about 24 hours; include more than one size.
4. **Scatter-gather**: one large inflow split across several mules, then reconsolidated downstream.
5. **Structuring**: many deposits just under the reporting threshold into a collector. Include a coordinated variant: several related accounts each depositing below the threshold and converging on one or more collectors.

**Decoys (legitimate but look suspicious): must NOT be flagged, or must be visibly downgraded**
- A busy merchant with huge fan-in and no forwarding.
- A payroll account with huge fan-out and no incoming fast flow.
- A payment processor or escrow-like account with genuine fast pass-through (hard case: shows the limit and the need for context).
- A family or friends group that sends money around casually in small amounts.
- A legitimate business supply chain with slow, multi-day hops.
- Harder decoys (see 19.1): a processor-like account that deliberately overlaps an aggregator, legitimate cycles (refunds, shared expenses, settlements, related accounts), and fixed common amounts.

**Robustness variants**
- Time jitter on hops, randomised split ratios, an extra legitimate-looking intermediate hop, a "low-and-slow" version that parks funds for days, and out-of-spec parameters (slower holds, lower retention). Typology parameters are sampled from wider ranges than detector defaults. Used to show how detection degrades.

**Other data ideas**
- Keep a hidden ground-truth table (account to role, typology, scenario id) for evaluation.
- Opaque account ids, so names do not reveal roles.
- Optional account attributes (age of account, account type, merchant flag) to support false-positive handling.
- Ability to load a user-supplied transaction file with a fixed, documented, versioned schema (the data contract in 19.2). The generator also emits refunds, reversals, pending, failed and duplicate records so the lifecycle rules are tested.
- Scale test data up in steps: a small clear demo set, and a larger one to show how it behaves.

## 5. Graph model

- Accounts are nodes; each transaction is a directed, time-stamped edge with amount (and optionally channel).
- Keep three views: the **full event view** (every transaction with its time and amount, for velocity and ordering) and the **collapsed view** (per ordered account pair: total volume, count, mean gap, for structural analysis; it stays directed).
- An undirected, volume-weighted view used **only** for Leiden community detection. Directional exposure and risk spreading use the directed event and collapsed views (19.3, 20.5).
- Dead-end accounts (no outgoing edges) may be real sinks, such as cash-outs or other banks; mark them as such using `counterparty_scope` (19.2, 19.3).
- Flow attribution with provenance (19.4) is computed on the event view and carries each transfer's estimated origin and path across hops.

## 6. Account-level features

- **Inflow-cohort retention** over rolling windows (near zero means pass-through), reported beside **account balance retention** for context only (19.4).
- **Hold time**: amount-weighted delay between attributed incoming and outgoing transfers, computed with FIFO flow attribution with provenance (19.4), with the median alongside and, where the offline sensitivity job has run, a LIFO range (19.4).
- **Pass-through share**: fraction of the window's inflow-cohort value forwarded onward within the rapid window at roughly the same amount.
- **Fan-in / fan-out** within a window, and the ratio of unique senders to unique receivers; only meaningful when paired with balanced inflow and outflow (this is what protects merchants and payroll).
- **Burstiness**: many transfers compressed into a short period.
- **Near-threshold amounts**: count of amounts just under the reporting threshold, plus repeated amounts and cross-account coordination signals (20.3).
- **Account age / history length** (low-history accounts are more mule-like).
- **Structural position**: how central the account is, how clustered its neighbours are.
- **Involvement counts**: number of cycles and chains the account participates in.

## 7. Detectors

Each detector has its own time window and amount-retention bounds, configurable separately. Section 20 holds the full methodology and supersedes the shorter descriptions below where they differ.

1. **Circular transactions**
   - Prune accounts that cannot be part of a cycle (no inflow or no outflow) before searching.
   - Time-ordered, depth-limited search (3–6 hops); amounts must be roughly conserved.
   - Report each cycle once, with members, amounts, duration, and value returned.
2. **Multi-hop / layering paths**
   - Expand paths forward and backward from suspicious accounts under time and amount constraints.
   - Score each path by how much value survives and how fast it travels (fast and lossless scores high; slow commercial flows score low).
   - Group parallel flows that share the same downstream route (for example 12 victims funnelled into the same chain).
3. **Mule and aggregator detection**
   - Fan-in then fast forwarding; identify the collector and the cash-out end.
4. **Scatter-gather detection**
   - Look for split and re-merge shapes: one source to many intermediates to one destination within a short window.
5. **Structuring detection**
   - Clusters of near-threshold amounts converging on one account.
6. **Community detection**
   - Use an algorithm that produces well-connected communities and avoids merging through hub accounts (a Leiden-type method is preferred over simple label propagation).
   - Flag a community when its density and velocity are high against **size- and activity-matched baseline communities**, with an analytical degree-based expectation for density as a reference (20.3). Not a raw percentile of all communities, and no graph-wide Monte Carlo rewiring in the live path. Treat communities as investigation regions (never as the owner of star-shaped mule networks, which the mule and scatter-gather detectors own) and validate them against the region-shaped planted typologies (20.3).
   - Show each community's size, mean risk, volume and flagged members.

## 8. Scoring and risk propagation

- **Base risk** per account: combine feature and detector evidence without needing labels (weighted rules and/or unsupervised anomaly scoring). Cycle and chain membership are strong evidence.
- **Propagation**: after base risk, spread risk to connected accounts.
  - Weight edges by share of volume and by how quickly money moved (fast, large flows pass more risk).
  - Keep the spreading strength modest (around 0.3–0.5), directional, proportional, depth-limited and decayed (20.5). Propagated risk alone never flags an account.
  - **A flagged account keeps its own base risk as a floor.** Neighbours can only raise a score, never dilute it.
  - Distinguish "this account behaves suspiciously" from "this account is exposed to suspicious accounts" (a victim, an unwitting intermediary or a beneficiary: exposure does not say which), and show both, split by direction of money (20.5).
- **Context adjustments**: down-weight accounts that match known commercial profiles (merchant, payroll, processor) when that attribute is available.
- **Final output**: base risk, propagated risk and reason codes per account; a risk and priority score per subgraph.

## 9. Output unit

- Two levels: **accounts** (ranked list) and **subgraphs** (a ring, a chain, a mule cluster, a community). The subgraph is the main alert; accounts are the way into it.
- Subgraph priority combines: member risk, suspicious value moved, speed, and number of victims or entry points.
- Overlapping detector findings are consolidated into one alert with expandable child findings; hub accounts never merge findings on their own (20.6).

## 10. Investigation dashboard

1. **Summary strip**: flagged accounts, flagged subgraphs, cycles found, layering chains, suspicious communities, total suspicious value.
2. **Prioritised queue**: filterable by typology, risk level, community; click any item to investigate.
3. **Network view**
   - Overview of flagged structures, and an **ego network** (1–3 hops) around any selected account.
   - Node size by volume, colour by risk (base vs propagated), edge thickness by amount; cycle and chain edges highlighted.
   - Colour-by-community toggle.
4. **Timeline view**: chronological view of the selected subgraph's transactions, so bursts, hold times and fast forwarding are visible.
5. **Multi-hop trace**: "where did the money come from / where did it go" with amounts and times for the selected account. Every trace carries an **attribution-confidence badge**: `attribution-stable`, or the flags that apply (`tie_sensitive`, `path_uncertain` with the compacted share, `reversal_uncertain`, `attribution-sensitive` with the LIFO range only when the sensitivity table for that `run_id` exists) (31.5).
6. **Explanation panel (reason codes)**: plain-language evidence, for example "in 2 time-ordered cycles; 96% of inflow forwarded; median hold time 4 minutes; part of risk inherited from upstream cluster".
7. **Controls**: time window, propagation strength, flag threshold, and per-typology parameters; the results update immediately.
8. **Investigator actions** (stretch): mark as confirmed / false positive / needs review; add notes; show a case summary that can be exported.

## 11. Evaluation and demo proof

- **Per-typology evaluation at four levels** (account, transaction, network, ranking, including precision@K), reported separately for mule networks, chains, cycles, scatter-gather and structuring, never one blended number, plus false-positive alerts per 1,000 legitimate accounts and candidate recall (section 23).
- **Ablation**: show lift over a baseline that sees only single-transaction amounts and frequencies. Then show the added lift from network features, then from risk propagation. This proves the central claim.
- **Decoy check**: report how many decoys were flagged, and how many were correctly downgraded.
- **Robustness test**: re-run on the jittered / low-and-slow variants and show how detection degrades. These out-of-spec and held-out numbers are the **headline results**; in-spec numbers are reported as a smoke test only (19.1, section 28).
- **Sensitivity**: show how results change as the time window and thresholds change.
- **Held-out check**: if any model is trained on planted labels, test it on data from a different generation seed and different typology parameters.
- **Alert-level metrics and recall waterfall**: alerts per planted network, duplicate alerts, collector and path recovery, and planted-account recall after each pipeline stage (section 23).
- **Runtime**: report how long each stage takes at each data size.
- **Reproducibility**: every result is tied to a `run_id` (section 24).

## 12. Key assumptions

- Laundering moves quickly (minutes to hours per hop) and loses little value.
- A reporting threshold exists and structuring sits just below it.
- Time-ordering matters: a path only counts if the transfers happen in sequence.
- Only transactions visible to the institution are in the data.
- Hand-set weights are a starting point, not a final model.

## 13. Known limitations (to state openly in the demo)

- **Closed-world view**: cash-outs and other-bank transfers look like dead ends, which cuts off tracing.
- **Legitimate fast movers** (processors, escrow, payroll) can be flagged without KYC or merchant context.
- **Low-and-slow schemes** that park funds for weeks escape fixed windows.
- **Synthetic evaluation bias**: strong results on planted patterns do not prove real-world accuracy; adversaries add jitter, random splits and legitimate-looking fronts.
- **Search limits**: bounded hop length and search budget mean very long or very dense structures may be missed.
- **Victims vs perpetrators**: propagated risk can touch innocent senders; the interface must show this as exposure, not guilt.
- No real customer data, identity linkage (device, address, phone) or case-management workflow.
- Further limitations (flow attribution and provenance as assumptions, unlinked refunds, indistinguishable decoys, truncated searches) are in section 27.

## 14. Priorities for the hackathon

**Must have (core demo)**
- Data with background, planted typologies and decoys, plus hidden ground truth.
- Graph construction, cycle detection, multi-hop / layering analysis, mule and pass-through detection.
- Account scoring with reason codes, risk propagation, community detection.
- Dashboard with ranked queue, network view, account explanation and multi-hop trace.
- Per-typology precision/recall and the baseline comparison.
- Global flow attribution with provenance, the canonical schema with integer amounts, UTC and lifecycle handling, the dense node index (19.2), tie-group handling and provenance fragment limits (19.4), alert consolidation with the compatibility check (20.6), the pre-registered matching protocol (23), the recall waterfall, truncation fields and `run_id` (sections 19, 20.6, 23, 24). Each custom mechanism named in this bullet is built at its **pass-1** level first (18.7); the pass-2 refinements listed there are should-have, not must-have.

**Should have**
- Scatter-gather and structuring detectors, timeline view, ego network with adjustable depth, parameter controls, decoy handling shown in the demo.
- Robustness and sensitivity results.
- Coordinated structuring detector, size- and activity-matched community baselines with an analytical density expectation (strength-weighted variant), alert-level evaluation metrics, the offline LIFO sensitivity job, the gated-vs-ungated candidate experiment (20.2) the blind-injector typology (19.1), the naive-join versus FIFO path-recovery comparison (23) and the pass-2 refinements of 18.7.

**Could have (stretch)**
- Investigator actions and notes, case export, load-your-own-data, community-colour view, offline runtime scaling chart on the million-row set, a short "story mode" that steps through one case, a time-aware community null model, Benjamini-Hochberg control over community scores, Monte Carlo rewiring as an offline check of the analytical null, pro-rata attribution sensitivity, alert stability under parameter changes, a run-diff view, finer account-history status handling.

**Future work (state, don't build)**
- Learning from confirmed cases, streaming / near-real-time detection, cross-institution graphs, identity and device linkage, adaptive thresholds for low-and-slow behaviour.

## 15. Suggested demo story

1. Show a normal-looking transaction list where nothing stands out on its own.
2. Run the system: show the summary strip and prioritised queue.
3. Open one ring: show the cycle, the timeline and the reason codes.
4. Open one mule network: trace victims to the cash-out end with the multi-hop trace.
5. **Show the attribution at work (31.5).** In the multi-hop trace, follow one chain of four hops and point at the origin account surviving across every hop, with its confidence badge (for example `attribution-stable`, or `tie_sensitive` / `path_uncertain` where the data is ambiguous). Then show the naive temporal-join result on the same chain from the attribution comparison (23): it double-counts and loses the origin. This is the 15-second answer to "why not a SQL join".
6. Show a decoy (busy merchant or payroll) that was correctly not flagged, and the hard decoy that shows the limit.
7. Show the ablation chart: baseline vs network vs propagation. Then show the degradation curves on out-of-spec and held-out data as the headline accuracy claim; the in-spec score is mentioned only as a smoke test.
8. Change a time-window setting live to show sensitivity.
9. Close with the limitations slide.

## 16. Open decisions (to resolve before building)

- Team split, and React vs Streamlit for the frontend (depends on frontend experience in the team). The rest of the stack is proposed in section 18. Settle the frontend choice before step 3 of the build order (18.5).
- ~~Data size for the demo~~ Resolved in 18.6: the live demo uses the small set; the large set is an offline benchmark only.
- Whether to include a supervised model at all, and if so how to keep the evaluation honest.
- Which stretch features to include given the time available.
- ~~Which currency and reporting threshold to assume for the structuring scenario~~ Resolved: demo currency is INR; the illustrative reporting threshold is 10,00,000 (a synthetic demo value, configurable; check against current regulation before any real use). The structuring detector's near-threshold band is expressed as a fraction of this threshold.

## 17. Working rules for Claude on this repo

- Do not train and evaluate on the same generator settings; keep ground truth out of detection code.
- Every detector gets: configurable parameters, a plain-language reason code, and a test against a planted case and a decoy.
- Prefer a small, clear, correct demo over a large, fragile one.
- When a design choice has trade-offs (for example how far risk spreads), expose it as a control rather than hard-coding it.
- Keep documentation of assumptions and limitations up to date as features change.
- Flow attribution is deterministic: order by (timestamp, transaction id), and keep the row-shuffle test passing.
- Report cycles, chains and communities as evidence for review, never as proof.
- Keep generator and detector parameters in separate configs; never tune detector defaults to the generator's ranges.
- Amounts are integer minor units, timestamps are UTC, and money is never summed across currencies.
- A linked reversal or refund is never processed as an ordinary transfer.
- Never let a single high-degree or commercial account merge findings into one alert.
- Unattributed flow is a data-completeness fact, not risk evidence.
- Every result must carry a `run_id`; every search result must record whether it was truncated.
- Every engine works on the dense `account_idx` (19.2); `account_id` strings appear only at ingestion and in API serialization.
- Conservation is measured against the inflow side of a hop, per slice only for 1-to-1 hops and at node-window level for many-to-1 and 1-to-many hops (19.4).
- Community detection never owns star-shaped networks, and community scores are descriptive, not significance tests (20.3).
- Exposure fields are named by the direction of the money (`outflow_exposure`, `inflow_exposure`), never by victim or perpetrator role (20.5).
- Headline accuracy claims use out-of-spec and held-out data; in-spec results are a smoke test (19.1).
- Events with the same timestamp are unordered: no same-instant chaining unless the source supplies a trusted sequence number (19.4).
- Never silently drop provenance: compaction preserves total amounts and is reported per run and per finding (19.4).
- Directional logic (attribution, exposure, detectors) reads only the directed views; the undirected graph is for Leiden only (19.3).
- Retention is inflow-cohort based and hold time uses arrival at the current account (19.4).
- Evaluation matching rules are fixed in a versioned protocol file before results are viewed (23).

## 18. Tech stack (revised)

Principle: a small, clear, correct demo beats a large, fragile one. Choose tools that serve the time-ordered, explainable detection logic and leave out infrastructure that does not. Section 26 records why each choice was made or changed.

### 18.1 Stack

| Layer | Choice | Why | Alternative considered |
|---|---|---|---|
| Language and config | Python 3.11, pydantic | Best graph and data ecosystem. Typed config and schema validation (also powers load-your-own-file and the data contract in 19.2). | Java (slower to iterate) |
| Data generation | NumPy, writing records straight to Parquet | Transactions are built directly as records and the graph is built once later. No extra graph library needed. | NetworkX (only if it clearly simplifies a generator) |
| Storage, querying, run store | DuckDB over Parquet | No server, strong analytical SQL and window functions, native Parquet, no duplicate transaction store. Also holds the `runs` table (section 24). | PostgreSQL (only for multi-user investigator state, stretch) |
| Feature transforms | Polars | Fast, parallel DataFrame API for rolling-window features. | pandas |
| Flow attribution and DFS searches | Plain Python (global event loop, per-account queues); Numba when profiling demands it | Provenance-carrying attribution is a sequential global pass and the searches are time-respecting DFS. SQL and joins express neither well. | Cython, Rust (overkill) |
| Graph analytics | igraph + `leidenalg` | Fast centrality, clustering, Leiden community detection. | NetworKit |
| Temporal detectors | Custom Python (time-respecting, budgeted DFS) | Library cycle finders ignore time order and amount conservation. | Raphtory (research extension) |
| Risk propagation | scipy.sparse | Efficient sparse matrix propagation. Speed is expected to be good and **must be benchmarked**, not assumed. | Plain loops |
| Anomaly arm | scikit-learn IsolationForest | Label-free supporting baseline and candidate route. | PyOD (optional) |
| Rule baseline | Plain Python/Polars | Non-ML baseline from single-transaction features (section 23). | n/a |
| Money representation | Integer minor units (paise) | Floating point corrupts sums and conservation checks. | float (rejected) |
| API | FastAPI | Typed, fast, automatic docs; validation errors and timeouts are explicit. | Flask |
| Frontend | React + TypeScript + Vite, Cytoscape.js (network), Apache ECharts (timeline, Sankey, charts) | Best investigation UX. | **Streamlit if no team member has frontend experience** |
| Testing | pytest + hypothesis | A planted-case test and a decoy test per detector; property tests for flow attribution and consolidation. | unittest |
| Results | Parquet / JSON evaluation tables, charted by the dashboard | Enough for the ablation and sensitivity runs. | MLflow (only if a trained model appears) |
| Packaging | Docker Compose, added last | Reproducible demo, not a detection feature. | Plain venv plus dev server |

### 18.2 Who does what (avoid duplicated engines)

- **DuckDB:** scanning Parquet, windowed SQL aggregates, persisted result tables, the `runs` table, parameter-keyed caches.
- **Polars:** feature transformations that benefit from the DataFrame API.
- **Python/Numba:** flow attribution with provenance and the time-respecting searches.
- **igraph:** graph structure, centrality, Leiden.
- **Rule:** pick the engine per step by benchmark, and avoid converting data back and forth between engines without a reason. Arrow makes handoffs cheap, but measure it.
- **Index rule:** igraph needs contiguous vertex ids, scipy.sparse needs matching row and column indices and Numba needs integer arrays, while DuckDB and Polars carry string ids. One `accounts` table maps `account_id` to a dense `account_idx` (19.2) right after validation, and every downstream array, vertex, matrix row and loop uses `account_idx` only. `account_id` comes back only in the FastAPI serialization layer. *Why:* mixed id conventions across five engines produce silent, wrong-but-plausible results.

### 18.3 Deliberately not in the core stack

| Technology | Reason |
|---|---|
| Neo4j / any graph database | The hard detectors (time-ordered, amount-conserving search) do not fit Cypher, so it would hold a copy of data the core logic does not use, plus sync, licensing and a second query language. In-memory adjacency serves ego networks and traces at demo scale. |
| PostgreSQL | Heavier than needed. SQLite or Postgres only for investigator actions and notes (stretch). |
| NetworkX / NetworKit | Redundant next to igraph. NetworkX `simple_cycles` ignores time and amounts and can explode on dense data. |
| PyOD as main engine | Unsupervised outlier scores flag merchants and payroll by design and give no reason codes. |
| GNNs (PyTorch Geometric), diffusion models, CNNs | Need labels or assume the wrong data shape; conflict with the no-training-on-planted-labels rule. Future work. |
| Redis, Celery | Avoided by the two-stage design (18.4). |
| Kafka, Flink, Raphtory | Streaming and research extensions; state, do not build. |
| MLflow | Overkill without a trained model; the DuckDB `runs` table covers reproducibility. |
| Multi-currency conversion | A `currency` field exists, but the demo is single-currency and mixed currencies are rejected until a conversion rule exists. |
| LLM summaries | Optional stretch. Reason codes are deterministic templates filled from computed evidence; an LLM may paraphrase them but is never the source of an explanation. |

### 18.4 Two-stage architecture (makes the live controls work)

- **Expensive stage (precompute and cache):** attribution, features, detectors, communities, consolidation. These depend on the time window and per-typology parameters. Cache by parameter set (each cached result is a `run_id`, section 24) and precompute a small grid of time windows for the live sensitivity demo. Changing the time window is an expensive change, not a slider.
- **Cheap stage (live in the API):** base score, exposure propagation, flag threshold. Sliders update from cached results. Speed is expected to be good, but it is to be benchmarked (iterations, graph size, matrix format, whole graph vs subgraph). The API returns a clear "configuration not cached" response for parameter sets that were not precomputed.

### 18.5 Build order and scope

*Why (review 4, section 31.6):* a dashboard built last meets mismatched API payloads in the final hours, and the performance targets in 18.6 had no early check. The order below keeps detectors and evaluation in sequence but fixes the API contract early.

1. Generator, data contract, validation, dense node index, ground truth, the IBM AMLworld adapter (column mapping to the contract) and the `eval_protocol` file with the A1 rules of 23, committed before any IBM result or label is viewed. Lifecycle rows start minimal (one refund, one forwarded-then-reversed case, one duplicate) and grow later (18.7).
2. Global flow attribution with provenance at pass-1 level (18.7), with its unit and property tests. **Run the benchmark now:** one FIFO pass over 100k transactions including provenance fragmentation, reporting time and peak memory (18.6 rule 3).
3. **Freeze the API response models** (pydantic) for alerts, findings, account explanation, trace and timeline, and serve fixture JSON from FastAPI. The frontend develops against the fixtures in parallel with everything below. The frontend choice (React or Streamlit) is settled before this step.
4. Features, candidate routes, the six detectors, scoring, exposure and consolidation at pass-1 level. The evaluation script runs after each detector lands, so the recall waterfall is built up incrementally.
5. Evaluation completion and run management.
6. Dashboard with **three essential views first**: prioritised queue, interactive network view, timeline with explanation and evidence, switched from fixtures to real results. Everything else (ego depth control, notes, exports) comes after these work reliably.
7. Pass-2 refinements (18.7), in the order listed there, as time allows.
8. Docker last.

### 18.6 Scope tiers: live demo vs offline artefacts

*Why (review item 1, section 28):* the spec describes more than a hackathon team can build and debug. The biggest time sinks are synthetic-generator edge cases and frontend state wiring, and both compete with evaluation. The rule below separates what must work interactively from what a script produces once and the dashboard only displays.

| Capability | Live demo path (interactive) | Offline script (writes Parquet/JSON keyed by `run_id`; dashboard displays) |
|---|---|---|
| Dataset size | Small set only: about 2k accounts, 50k to 100k transactions | Large set: 50k to 100k accounts, a few million transactions |
| Flow attribution | FIFO | LIFO (queue-discipline switch) per `run_id`; pro-rata is stretch |
| Detectors | All six, on the small set, with the unfiltered structural route | Same code, gated candidate route on the large set; runtime per stage |
| Community flagging | Matched baselines plus analytical density expectation | Optional Monte Carlo rewiring check on the small set (stretch) |
| Evaluation | Ablation, decoy check, alert-level metrics on the small set | Degradation curves, held-out configs, gated-vs-ungated experiment, scaling chart |

Rules:
1. The live API never loads the large set. Large-set runs and the LIFO job are scripts.
2. Offline results are tables keyed by `run_id`. The dashboard reads them; a missing table shows "not computed", never an empty chart or a fabricated value.
3. FIFO and all six detectors stay live: FIFO provenance is the core claim, every detector's conservation check reads from it, and the target is a single pass over 100k transactions in seconds, to be confirmed by a benchmark that includes provenance fragmentation (memory and runtime both reported, 19.4). What is cut is surface area, not the central idea.
4. **Cut order if time runs short (first cut first):** pro-rata attribution; the pass-2 refinements of 18.7 (in the order listed there); the blind injector (32.2); time-aware community null; Monte Carlo rewiring check; Benjamini-Hochberg over community scores; million-row scaling chart; LIFO sensitivity job; ego-network depth control, notes and export. The three essential views, FIFO attribution, the six detectors, consolidation and per-typology evaluation are not on the cut list.

### 18.7 Implementation tiers for the custom algorithms

*Why (review 4, section 31.1):* tie-group allocation, slice compaction, the reversal ledger and component-level consolidation are custom stateful algorithms, not library calls. The designs in 19.4 and 20.6 stay as written; this table says what to build first. Pass 1 is correct and conserves money; pass 2 adds precision and sensitivity flags. No pass-2 item starts until its pass-1 level works and passes its tests.

| Mechanism | Pass 1 (build first) | Pass 2 (add if time, cut in this order) |
|---|---|---|
| Tie groups (19.4) | Aggregate demand, consume pre-timestamp lots once, contiguous cut in (destination `account_idx`, `amount_minor`, `transaction_id`) order | Mirror-order rerun and the `tie_sensitive` flag |
| Compaction (19.4) | Level 1 lossless merge and Level 3 `residual`, so limits are enforced, totals conserved and `compacted_share` reported | Level 2 lossy smallest-first merge |
| Reversals (19.4) | Restore outstanding lots by `direct_tx_id`, record the memo adjustment, net settled flow, `reversal_uncertain` on findings that use adjusted slices | Per-slice `reversal_adjusted` marking and descendant inheritance for partial reversals |
| Consolidation (20.6) | Shared-transaction and overlap-coefficient links with hub exclusion, temporal compatibility, span cap, connected components, child findings | Flow-continuity check through slices, bridge materiality, one-decision-per-pair memory, `related_alerts` |
| Generator lifecycle rows (19.1) | One refund, one forwarded-then-reversed case, one duplicate, one pending and one failed record | Full lifecycle coverage across scenarios |

Tests for pass-2 items are written with the pass-1 tests and marked expected-fail until the refinement lands. Every run records which pass-2 refinements were enabled (24), so a result is never attributed to a mechanism that was off.

## 19. Approach and methodology

### 19.1 Test data and how it avoids testing our own assumptions

Background activity, planted typologies and decoys are as in section 4. Implementation choices and the reasons for them:

- **Seeded, config-driven.** One generator config (seed, sizes, threshold, typology parameters) using `numpy.random.default_rng(seed)`. *Why:* reproducibility; the same seed must give the same data.
- **Background:** heavy-tailed activity (Zipf or lognormal rates, preferential attachment), customer clusters via a stochastic block model, hour-of-day Poisson intensity plus scheduled paydays and month-start bills, lognormal amounts per account type. *Why:* uniform random data makes everything look like an anomaly and gives community detection nothing real to find.
- **One injector per scenario**, all with the same interface. Robustness variants are parameters on the same injectors. *Why:* adding a typology or variant must not mean new plumbing.
- **Lifecycle rows are generated too:** refunds, reversals, pending, failed and duplicate records, so the data-quality paths in 19.2 are tested rather than assumed. A multi-depositor, multi-collector structuring variant covers coordinated structuring.
- **Two output files:** `transactions` and `ground_truth`. Detection code never imports ground truth. Account ids are opaque and shuffled. *Why:* labels in the detection path would invalidate every metric.
- **Anti-circularity rules.** *Why:* detectors that look for 90 to 98% pass-through will trivially find data generated with 90 to 98% pass-through; the evaluation would partly be predetermined.
  - Generator and detector configs are separate files.
  - Typology parameters are sampled from **wider ranges than detector defaults**, including out-of-spec variants (slower holds, 60 to 70% retention layering, partially overlapping typologies).
  - Whole generator configurations are held out, along with unseen typology combinations.
  - Results are reported as **degradation curves against generator parameters**, not one headline score.
  - **Headline numbers are the out-of-spec and held-out ones.** In-spec accuracy (for example a planted 85 to 95% return found by a detector with an 80% bound) shows the search code has no bugs, not that it generalises, so it is labelled a smoke test and is expected to be near 1.0; a drop from there means a bug and it doubles as a regression guard. *Why (review item 4a):* one author writes both configs knowing the functional form, so in-spec performance is partly tautological even with separate files.
  - **One blind injector.** A second team member writes one typology injector (default: a cycle or chain variant with variable hop count, uneven splits and a different timing distribution) from a one-paragraph plain-language description, without reading the detector config or code. Its recall is reported separately and is never averaged into other numbers. *Why:* separate files do not remove the shared author's knowledge; a different author does, cheaply. Once the external benchmark evaluation of 23 is in place, the blind injector becomes a cut candidate (A1, 32.2), because the external labels now carry the independence argument.
- **Harder decoys**, beyond the clean merchant, payroll and family cases. *Why:* a clean merchant flag can solve the synthetic example without solving the real classification problem.
  - A processor-like account with large fan-in, fast forwarding, low retention and dense connections that deliberately overlaps an aggregator. Run it with and without the merchant/processor flag; if results collapse without the flag, say so.
  - Legitimate cycles: refund and reversal pairs, rotating shared expenses, business settlements, transfers between related accounts.
  - Common fixed amounts (rent, fees) that cluster near typical values.
- **Two sizes** from the same config: a small demo set (about 2k accounts, 50k to 100k transactions) used for everything interactive, and a larger set (50k to 100k accounts, a few million transactions) used **offline only** for the runtime scaling chart and the gated-candidate experiment (18.6). *Why:* the large set adds no interactive value and costs memory, cache time and debugging time.

### 19.2 Data contract, lifecycle and data quality

**Canonical input schema (versioned; also the format for user-supplied files):**

| Field | Type | Purpose |
|---|---|---|
| `transaction_id` | string | Unique transaction identity |
| `source_account` | string | Sender |
| `destination_account` | string | Receiver |
| `amount_minor` | integer | Amount in the smallest currency unit (paise). *Why:* floats break sums and conservation checks. |
| `currency` | string | Currency code; the demo is single-currency, and mixed currencies are rejected until a conversion rule exists |
| `timestamp` | UTC timestamp | Event time. *Why:* mixed local times would silently corrupt ordering and hold times. |
| `status` | enum | completed, pending, failed, reversed |
| `transaction_type` | enum | transfer, refund, reversal, other |
| `original_transaction_id` | string, optional | Links a refund or reversal to the transaction it corrects |
| `sequence_no` | integer, optional | Intra-timestamp order supplied by the source; used only when the source declares it trustworthy (config `ordering_trusted`), otherwise ignored for causality (19.4). The source's timestamp resolution is declared in the config (`timestamp_resolution`) |
| `channel` | optional string | UPI, bank transfer, card, etc. |
| `counterparty_scope` | enum | internal or external to the observed institution. *Why:* it drives dead-end handling and attribution. |

**Transaction lifecycle semantics.** *Why:* a refund processed as an ordinary transfer creates an artificial cycle and distorts flow attribution.

| State or type | Treatment |
|---|---|
| Completed | Included in the graph |
| Pending, failed | Excluded from completed-flow analysis |
| Duplicate `transaction_id` | Deduplicated; conflicting duplicates are quarantined |
| Reversal | Linked to the original; restores the affected slices to the original sender's provenance and does not create a new flow, so it cannot form a cycle |
| Refund, partial refund | Linked by reference; the actual refunded amount is represented |
| Unlinked same-amount return | Indistinguishable from an independent transfer, so it is treated as one and scored by the cycle signals (stated as a limitation) |

**Time semantics.** UTC is canonical. `event_time` is kept separate from `ingest_time`. Batch runs sort by event time. Late-arriving transactions require a re-run (streaming is future work). Equal timestamps are ordered by `transaction_id`.

**Account history status.** *Why:* an unexplained outgoing transfer is not automatically suspicious; it may simply come from funds outside the observed data.

| Status | Meaning | Unattributed outflow means |
|---|---|---|
| `new_zero` | New account with a known zero opening balance | A data-completeness signal, not suspicion |
| `known_opening` | Opening balance known | Handled via an opening lot |
| `history_unavailable` | Existing account, earlier history missing | Expected; labelled "external funds" |
| `inconsistent` | Incomplete or contradictory records | A data-quality flag |

Unattributed flow **contributes nothing to risk** on its own.

**Validation and versioning.** Malformed timestamps, negative amounts, missing ids and dangling transaction references are quarantined, not silently dropped, and the count is reported. The input schema and generator config are versioned.

**Dense node index (derived, not part of the input contract).** Immediately after validation, build one `accounts` table mapping `account_id` (string) to `account_idx` (uint32, 0 to N-1). The index is assigned by sorting `account_id`, so the mapping is identical for any row order and the row-shuffle test in 19.4 stays valid. Transactions gain `src_idx` and `dst_idx`. Every downstream structure uses these indices only: igraph vertices, scipy.sparse rows and columns, Numba arrays, lot queues and Leiden membership vectors. Isolated accounts keep their index so matrix shapes never change. igraph renumbers vertices in induced or pruned subgraphs, so every subgraph carries a vertex attribute holding the global `account_idx` and results are mapped back through it. `account_id` is re-attached only in the FastAPI serialization layer. *Why (review item 6):* DuckDB and Polars carry string or int64 ids while igraph, scipy and Numba need contiguous integers; converting ad hoc at each handoff produces silent, plausible-looking errors. *Tests:* id to idx round trip; vertex count equals account count; subgraph mapping back to global idx; identical mapping under shuffled input.

### 19.3 Graph model

Three views built from the same transactions, kept strictly separate:

| View | Direction | Responsibility |
|---|---|---|
| **Directed event graph** | Directed, time-stamped, per transaction | Temporal ordering, flow attribution, tracing, all time-respecting searches and **directional exposure** (`outflow_exposure`, `inflow_exposure`) |
| **Directed collapsed graph** | Directed, per ordered account pair | Structural relationships and aggregate directional activity (total volume, count, mean gap). Structural analysis only; it loses order and individual amounts, so it is never used to judge sequences |
| **Undirected weighted graph** | Undirected | **Leiden community detection only**; derived from the collapsed graph |

Rule: exposure, propagation, attribution and every detector read only the directed views. The undirected graph is never an input to exposure. *Why (review 2, section 29.4):* the direction of money is the observable fact the exposure names rest on, and an undirected view cannot distinguish sending from receiving.

Dead-end accounts (no outgoing edges) are marked as possible real sinks (cash-out, other bank, `counterparty_scope = external`), not treated as proof of anything. *Why:* the closed-world data view makes legitimate exits look like dead ends.

### 19.4 Flow attribution with provenance

Money is fungible: if an account receives 10,000 from A and 5,000 from B and sends 8,000 to C and 7,000 to D, nothing proves which outflow came from which inflow, and a naive temporal join double-counts. We use **FIFO lot consumption as an explicit, reproducible analytical assumption**, never as proof of the true money trail. Attribution must also carry provenance across hops; otherwise C could record B as its source and lose the fact that the funds started at A.

**Global single pass.** Process all events once, with a FIFO queue of lots per account. It cannot run independently per account because provenance moves between accounts. Sorting by `(timestamp, transaction_id)` gives **reproducibility only; transaction ids carry no causal meaning**.

**Tie groups (review 1A, section 29.1).** Events whose timestamps are equal at the source's declared timestamp resolution form a tie group and are treated as **unordered**.
- Inside a tie group, outflows consume only lots that existed **before** the group's timestamp. Inflows of the group create their lots only after all outflows of the group are processed. An inflow at time t therefore never funds an outflow at time t by default.
- **Allocation procedure for several outflows of one account in a tie group (review 3, section 30.1).** The group is handled as one aggregate demand, so two implementations produce identical transaction-level paths:
  1. *Aggregate:* D = the sum of the amounts of that account's outflows in the group.
  2. *Consume once:* take lots from the pre-timestamp queue oldest-first up to D, exactly as for one outflow of amount D (slices, rapid and stale buckets, partial last lot). Every lot is consumed once, never once per outflow. A shortfall becomes one `external` slice at the end of the consumed stream.
  3. *Order the outflows* by (destination `account_idx`, `amount_minor`, `transaction_id`), all ascending. `account_idx` comes from sorted account ids (19.2), so the order is the same under any row shuffle; `transaction_id` is only the last tie-breaker and carries no causal meaning.
  4. *Cut:* hand the consumed stream to the outflows in that order as contiguous segments of exactly each outflow's amount. A slice that straddles a boundary is split into two integer parts. Each outflow creates its lot at its receiver with its own slices and this hop appended. Slice and fragment limits apply after the cut.
  5. *Mark sensitivity:* repeat step 4 with the order reversed. If any outflow's slice composition by (origin account, hop count) differs between the two orders, the group is `tie_sensitive`, and so is every finding that uses one of its outflows as path, hold-time or conservation evidence. If every consumed slice shares one origin and hop count, nothing is flagged. The reversed run is a check only and never feeds results.
  - *Order-independent invariants:* the total taken from each lot, the account's remaining queue, the total attributed amount and each outflow's total amount.
  - *Example:* lots X 5,000 and Y 7,000; outflows of 6,000 to D1 and 4,000 to D2 (D1 sorts first). D = 10,000 consumes X 5,000 and Y 5,000 (Y keeps 2,000). Cut: D1 gets X 5,000 + Y 1,000, D2 gets Y 4,000. Reversed order: D2 gets X 4,000, D1 gets X 1,000 + Y 5,000. The compositions differ, so the group is `tie_sensitive`; the totals are identical.
- If the source supplies `sequence_no` and declares it trustworthy (`ordering_trusted`), events sort by `(timestamp, sequence_no)` and chaining inside the timestamp is allowed in that order.
- Chaining inside a tie group without a trusted sequence is available only as a **hypothetical sensitivity run** (`same_timestamp_chaining`, off by default). Its outputs are labelled hypothetical everywhere they appear and never feed the headline results.
*Why:* an id order would create a path that exists only because of an arbitrary sort. Not creating a path is the conservative failure, and the hypothetical run measures what it costs.

**Data model**
- A **lot** is an inflow held in an account's queue: its arrival time, remaining amount, a list of **provenance slices** and `direct_tx_id`, the transaction that placed the lot in this account's queue (review 4, section 31.2). Each completed transfer creates exactly one lot at its receiver, so `direct_tx_id` is unique per lot. It is distinct from a slice's `origin transaction`, which names where the value entered the observed data.
- A **slice** is `(origin account, origin transaction, amount, parent lot pointer, hop count, hop timestamp)`. Parents are pointers, not copied paths, so memory stays bounded. Provenance depth is capped at the detector hop limit; older history collapses into an "older origin" marker and is flagged as truncated.

**Fragmentation limits and compaction (review 1C, section 29.3).** Parent pointers do not bound the number of slices, so the limits are explicit and configurable:
- At most **64 slices per transfer** and at most **512 fragments per account queue**.
- **Level 1, lossless:** merge slices that are pieces of the same parent lot (same origin account, parent pointer and hop count) by summing amounts.
- **Level 2, lossy, only if a limit is still exceeded:** merge the smallest slices, ordered by amount, then origin account, then transaction id (deterministic), into a `compacted` slice. It keeps the summed amount, the origin account if all merged slices share one (otherwise `mixed`), the earliest and latest hop timestamps and a count of merged slices, and it drops the parent pointer.
- **Level 3, only if still exceeded:** collapse the remainder of the queue into one `residual` slice.
- Integer totals are preserved at every level; no fragment is ever silently discarded. Lot arrival times are unaffected, so hold time is unaffected. Compaction merges slices **inside** lots only: a lot is never merged with another lot and always keeps its `direct_tx_id` and arrival time, so reversal lookup and hold time stay exact after compaction.
- **Reporting:** per run, slices compacted, amount compacted, share of total flow compacted and peak fragments per queue. Per finding, `compacted_share` of its path evidence value. A compacted slice counts toward conservation totals but is never used as path evidence for a specific origin. A finding above a configurable `compacted_share` (default 10%) is marked `path_uncertain`. Depth truncation is reported the same way.
- *Why:* the system may lose path detail but must not lose money, and a reviewer must be able to tell a reconstructed path from a guess.

**Each outflow**
1. Consumes lots oldest-first, taking slices from them.
2. Creates new lots at the receiver carrying those slices, with this hop appended. Splits scale slices proportionally; recombinations keep partial provenance as separate slices in one queue.
3. Records any amount beyond available lots as an explicit unattributed (`external`) slice, never discarded.
4. Enforces **conservation**: the slices on a transfer sum exactly to the transferred amount (integer arithmetic).

Anything not forwarded (a fee, or funds still held) stays in the sender's remaining lots as balance.

**Three buckets per outflow**, preserving proportions as slices:

| Bucket | Meaning | Counts as rapid-flow evidence |
|---|---|---|
| Rapid-attributed | Consumed from lots younger than the window W | Yes |
| Stale-attributed | Consumed from lots older than W | No |
| Unattributed | Exceeds all available lots | No |

**Window semantics:** expiry changes eligibility, not existence. An old lot stays in the queue for balance accounting but anything consumed from it is stale and excluded from rapid evidence. Because FIFO consumes the oldest lots first, parked balances shield newer funds correctly.

**Reversals (review 1B, section 29.2):** a reversal is not equivalent to putting money back into an untouched queue, so it is split by where the funds are. Behaviour follows a per-source `reversal_semantics` setting (default `recall`).
- **Outstanding part:** the portion of the original transfer's lot still sitting unforwarded in the recipient's queue is removed from the recipient and returned to the original sender with its original provenance. The lot is found by `direct_tx_id` equal to the original transaction id, never by origin account, because two transfers from the same origin are otherwise indistinguishable in one queue. A partly consumed lot contributes its remaining amount. The outstanding amount is that remaining amount, and the restored amount is the smaller of the reversed amount and the outstanding amount.
- **Forwarded part:** funds already forwarded downstream are **not** restored. Downstream history is preserved, a **compensating adjustment** is recorded against the original edge for the forwarded amount, and the downstream slices that descend from the reversed transfer are marked `reversal_adjusted`. Any finding built on them is `reversal_uncertain`.
- **Ledger rules (review 3, section 30.2).** Two layers stay apart: the *observed ledger* (immutable gross history) and the *analytical layer* (lots plus a memo of adjustments). No money is created or lost because adjustments are never part of the lot totals.
  - *Identity per reversal:* reversed amount r = restored + adjusted, where restored = min(r, outstanding) and adjusted = r − restored. An r above the original amount is quarantined (19.2).
  - *Effective balance* of an account = the sum of its remaining lots, never negative. An adjustment is a **memo entry, not a balance entry**: it never adds to or subtracts from any lot. Only the restored part moves lots, from recipient to sender, so the sum of all lots is unchanged by every reversal.
  - *Adjustment record:* reversal id, original transaction id, amount, creditor (original sender), debtor (original recipient) and pointers to the downstream slices it marks. It reports an unrecovered amount and does not say who bears the loss. The adjustment total is reported per run.
  - *Net settled flow* of a reversed edge = gross amount − restored amount. The adjusted amount is **never subtracted again**: those funds really moved on, and subtracting both would show them back at the sender and still held downstream.
  - *Recipient cohort:* the restored part is removed from the recipient's effective inflow, so it counts as neither forwarded nor retained.
  - *Downstream provenance:* adjusted slices keep their origin and path (A to B to C) and stay in the holder's balance and cohort metrics, since the money did arrive. They are marked `reversal_adjusted`, descendants inherit the mark within the depth cap, and any finding using them is `reversal_uncertain`. For a partial reversal only the adjusted amount is marked, earliest hop timestamp first, then transaction id, splitting a slice if needed.
  - *Downstream calculations* (value moved, exposure weights in 20.5, conservation, cycle return ratio) use net settled flow. The adjusted amount is reported in its own field and is never added to value moved, and a restored amount is never a return in a cycle (a linked reversal is not a flow).
  - *Worked ledger* (A opens with 10,000, B and C with 0; A sends 10,000 to B, B forwards 9,000 to C, then the 10,000 transfer is reversed):

    | Step | A | B | C | Memo |
    |---|---|---|---|---|
    | After A to B | 0 | 10,000 | 0 | none |
    | After B to C | 0 | 1,000 | 9,000 | none |
    | After reversal | 1,000 | 0 | 9,000 | adjustment 9,000: creditor A, debtor B, marks C's lot |

    The sum of lots is 10,000 at every step. Gross history: A to B 10,000, B to C 9,000, linked reversal 10,000 (not an edge). Net settled flow: A to B 9,000, B to C 9,000, so the path value is counted once. B's cohort: effective inflow 9,000, forwarded 9,000, retention 0. C's lot: origin A, path A to B to C, `reversal_adjusted`. Partial variant (reversal of 4,000): restored 1,000, adjusted 3,000, and 3,000 of C's 9,000 is marked.
- A partial refund follows the same split for the refunded amount. An unlinked reversal is an ordinary transfer (19.2). A linked reversal is never a new flow for cycle detection.

**Amount-weighted hold time** per outflow, not a plain average:

  H = Σ aᵢ · (t_out − tᵢ) / Σ aᵢ

with aᵢ the amount taken from lot i and sums over attributed lots only. **tᵢ is the lot's arrival time at the current account** (the time the lot was created in this account's queue), never the original transaction's timestamp or an upstream hop time. *Why (review 3):* otherwise downstream hold times silently include upstream transit time. The account-level figure is the amount-weighted aggregate, with the median across outflows alongside as a robust check. *Why:* an outflow built from lots that arrived at different times has no single arrival time.

**Derived metrics:** pass-through share and retention as defined in the cohort paragraph below; end-to-end time and path from slice provenance; a cycle's return ratio from the slices at a member whose origin is that same member. Cycle and chain "value conserved" use attributed amounts, not raw edge amounts. *Why:* this turns multi-hop tracing into reconstructed fund-flow paths instead of merely temporally adjacent transactions.

**Retention and pass-through definitions (review 3, section 29.5).** Two distinct concepts, never interchanged:
- **Account balance retention** = closing balance at the end of the window / (opening balance + inflow in the window). It includes opening and historical balances, is always at most 1 and is context only.
- **Inflow cohort** = the lots created at the account during the observation window. **Inflow-cohort retention** = the share of the cohort's value still unspent at the end of a defined observation horizon (default the detector window plus a configurable margin). **Cohort pass-through share** = the share of the cohort's value consumed by outflows within the rapid window of arrival. FIFO consumes older lots first, so opening balances cannot be mistaken for cohort funds.
- Detector retention bounds, the conservation table below and the pass-through features use the cohort definitions, so an account holding 90,000 from before the window and receiving 10,000 in it is judged on the 10,000.
- *Why:* remaining balance divided by window inflow can reach 10 in that example, which is a correct number and a wrong interpretation, and a bound on it is meaningless.

**Conservation granularity (review item 2B).** "Value conserved" is always measured against the **inflow side** of a hop, and the unit of the check depends on the hop shape:

| Hop shape | Unit of the check | Check |
|---|---|---|
| 1-to-1 (one inflow lot consumed by one outflow) | The slice | Forwarded share = slice amount taken from that lot / that lot's amount, within the detector's retention bound |
| Many-to-1 (fan-in, smurfing: several deposits consumed by one outflow) | The node-window | Sum of rapid-attributed slices into the outgoing edge is approximately the outgoing amount, and that sum / total inflow in the window is within the retention bound |
| 1-to-many (scatter) | The node-window | Sum of slices leaving to all receivers from the same source lot(s) / source lot amount is within the bound |
| Many-to-many | Node-window on both sides | Both of the above |

*Why:* take ten deposits of 900 and one outgoing wire of 8,800. FIFO slices the wire into nine slices of 900 and one of 700. Each slice is about 10% of the **outgoing** wire but 100% of the **deposit** it came from, so dividing by the next outgoing edge would fail every smurf hop while dividing by the inflow lot passes. The last slice is partial (700 of 900 = 78%, because FIFO leaves 200 in the lot), which would fail an 80% per-slice bound even with the correct denominator, so per-slice tests are used only where the hop is 1-to-1. Chain value-surviving is the slice amount at the end of a path divided by the slice amount at its origin, the same computation as the cycle return ratio.

**Attribution uncertainty (review item 1):** FIFO is the primary reconstruction and the only attribution in the live path. LIFO runs as an **offline sensitivity job** per `run_id`: it is the same global pass with each account's lot queue consumed newest-first, so it is a small change to the queue discipline. Pro-rata is a stretch item because splitting every lot proportionally multiplies slices and is the hardest variant to keep within the memory bound above. Disagreement between methods is reported as a range, never as alternative answers, and reason codes show a range only when the sensitivity table for that `run_id` exists. Differences compound across hops, so ranges widen downstream; that is intended and is cited in reason codes. A finding is **attribution-sensitive** if the range crosses a configurable tolerance. A strictness setting chooses whether evidence must hold under FIFO only (default) or under all computed methods (conservative; available only after the sensitivity job has run).

**Tests:** the worked example (A=10,000, B=5,000, outflow 12,000 gives A 10,000, B 2,000, B remaining 3,000); the multi-hop example (A inflow 10,000, B outflow 9,800, C outflow 9,600 gives C's lot path origin→A→B→C and D's lot path A→B→C→D); unmatched outflow lands in unattributed; stale lot is not rapid evidence; a reversal returns only the outstanding lots to the sender and records an adjustment for the forwarded part (A sends 10,000 to B, B forwards 9,000 to C, reversal restores 1,000, records 9,000, flags C's lot, creates no money); tie-group tests (A to B and B to C at the same timestamp is not attributed by default, shuffled ids give identical lot consumption, coarse timestamp resolution forms one tie group, a trusted sequence number allows chaining); fragmentation stress test (repeated split and recombine stays under the limits, totals conserved, deterministic output, compaction reported); cohort test (90,000 opening balance plus 10,000 inflow gives cohort retention from the 10,000 only, and hold time uses arrival at the current account); split and recombination conserve amounts; property tests (slices sum to the transferred amount, no lot over-consumed, identical output under row shuffling); the smurfing example (ten deposits of 900, one outflow of 8,800: nine slices of 900 and one of 700, node-window conservation 8,800 / 9,000 holds and no per-slice failure) and its mirror (one inflow scattered to ten receivers and reconsolidated). **Added tests (section 30):** the tie-group allocation example (X 5,000, Y 7,000, outflows 6,000 and 4,000 gives the two compositions above, flagged `tie_sensitive`, identical totals, identical result under shuffled rows, and no flag when all consumed slices share one origin and hop count); the reversal ledger example (lots sum to 10,000 before and after, restored + adjusted = reversed amount, net settled A to B is 9,000 and not 0, B's cohort retention is 0, the adjusted amount is absent from value moved) and its partial variant (reversal of 4,000).

### 19.5 Account features

Computed per account and rolling window from the event view and the attribution output: inflow-cohort retention and account balance retention, amount-weighted hold time (with range), pass-through share, unattributed share (informational, not risk), fan-in and fan-out with unique sender/receiver ratio (only meaningful paired with balanced inflow and outflow, which is what protects merchants and payroll), burstiness, near-threshold and repeated-amount counts, account age and history status, deviation from the account's own history, structural position (centrality, clustering), and involvement counts (cycles, chains).

## 20. Detection methodology

### 20.1 Detection flow

1. Validate and normalise input (19.2), then run global flow attribution (19.4).
2. Compute features (19.5).
3. Generate candidates from **three routes** and take their union (20.2).
4. Run the structure detectors (20.3); each has its own window and amount-retention bounds, set independently.
5. Score accounts with weighted rules and reason codes (20.4).
6. Compute exposure separately from base risk (20.5).
7. Consolidate overlapping findings into alerts and rank them (20.6).

**Key idea:** behavioural features nominate suspects and structural searches confirm them. An account needs **speed, conserved value and a suspicious structure together** to rank high; a single signal (a hub, a cycle, fast movement) is not enough. That combination separates mules from merchants and payroll accounts.

### 20.2 Candidate generation (no single filter)

A single behavioural filter can miss exactly the cases the graph is meant to find: a mule that holds funds for hours, layering with 60 to 70% retention, an account active only occasionally, or a network where no member has an extreme feature. So candidates are the **union of three routes**:

- **Behavioural:** unusual retention, velocity, pass-through, burstiness.
- **Structural:** membership in any cycle, chain, fan-in/fan-out, scatter-gather or flagged community, found by structure searches run **without a behavioural pre-filter**.
- **Anomaly:** Isolation Forest outliers on the feature vector.

At demo scale the structural searches run over the whole pruned graph, so nothing can be filtered out. The filters only gate the costly chain expansion on the large dataset. Recall is measured after every stage, not just after candidate generation (the **recall waterfall**, section 23). Retention bounds are detector parameters, so low-retention layering is testable rather than excluded by design.

**Gated-vs-ungated experiment (review item 4b).** Running structure searches ungated at demo scale is only a meaningful claim if the gated configuration is measured too. On the demo set run both: ungated gives the recall ceiling, gated is the production configuration used on the large set. Report planted-account recall, precision, candidate count and runtime for each, per typology, plus which route nominated each planted account. On the large offline set run gated only (ungated is infeasible there by design) and report the same quantities, labelled as lower-confidence because no ungated ceiling exists at that scale. *Why:* otherwise the question "which route drops planted accounts" is not testable and the large-set runtime claim has no recall number attached.

### 20.3 Detectors

Every search result carries `search_complete`, `expansions_used`, `budget` and `truncation_reason`, so truncation is data and not a log line.

**Circular transactions**
- *Method:* prune accounts with no inflow or no outflow; time-respecting, depth-limited DFS (3 to 6 hops) with a search budget. Each hop must occur after the previous one, within a per-hop gap and an overall window; value conserved is read from provenance.
- *Scoring (several independent signals, not one):* completion time, return ratio, attributed-flow plausibility, history and recurrence between participants, and whether the participants have a legitimate recurring relationship. A cycle is reported as **evidence, not proof**.
- *Edge cases:* linked refunds and reversals never form cycles (19.2); unlinked same-amount returns, shared expenses, business settlements and related-account transfers are included as decoys and scored down by the signals above. Multiple transactions between the same pair stay separate event edges. Splits and recombinations are handled through provenance slices. Each cycle is reported once in canonical form (rotation fixed by earliest event).

**Multi-hop / layering paths**
- *Method:* expand forward and backward from seeds under time and retention constraints, using the provenance-reconstructed paths; score by value surviving and speed (fast and lossless scores high, slow commercial flows score low); group parallel flows sharing the same downstream route (for example 12 victims into one chain).
- *Edge cases:* retention bounds are configurable and tested out of spec (60 to 70%); branching is handled via proportional slices; bounded depth and budget, with truncation recorded.

**Mule and aggregator**
- *Method:* many small credits from many unique senders, fast attributed forwarding to a collector, near-zero retention; identify the collector and the cash-out end.
- *Edge cases:* requires balanced inflow and outflow, which protects merchants (no forwarding) and payroll (no fast inflow). Young or low-history accounts add weight. A processor look-alike is separated by context and network evidence where possible; where it cannot be, that is shown as a limitation (section 27).

**Scatter-gather**
- *Method:* one source to k intermediates to one destination within a short window; split and re-merge amounts must reconcile through provenance.
- *Edge cases:* tolerates one extra legitimate-looking hop (parameter); requires speed so slow supply chains are not matched.

**Structuring (single collector and coordinated)**
- *Method:* clusters of near-threshold amounts converging on one account. The **threshold is configurable** (jurisdiction and transaction type dependent; the demo default and currency are set in config and documented).
- *Threshold-free signals:* repeated amounts, timing clustering, common destination, shared sender groups, deviation from the account's own history.
- *Coordinated structuring (explicit objective):* repeated near-threshold activity across related accounts, multiple accounts converging on shared or multiple collectors, similar timing across accounts, shared counterparties. *Why:* individual accounts may each look innocent while the pattern across them is not. Output is "coordinated pattern", never "same owner", because there is no identity or device linkage.
- *Edge cases:* legitimate fixed amounts (rent, fees) are checked against recurrence history; a fixed threshold is easy to evade, so threshold-free signals can still raise evidence.

**Community detection**
- *Method:* Leiden on the weighted undirected graph, run at more than one resolution. Hub edges are **down-weighted, not removed**, so a star stays connected but unrelated neighbourhoods are not pulled together through the hub. *Why Leiden:* better-connected communities than Louvain or label propagation.
- *Scope (review item 2C):* the undirected projection discards direction, so Leiden is only a **macro-region partitioner**. It is not asked to find star-shaped networks (one aggregator with many peripheral mules): a star has no internal triangles and is the job of the mule and scatter-gather detectors. Community velocity and density are computed from attributed, directed flows in the event view, so direction is lost in the partition but not in the statistic. A **minimum community size** (default 8 accounts) applies; smaller structures belong to the structure detectors.
- *Flagging (review item 2A):* density and velocity are compared against **size- and activity-matched baseline communities from the same partition** (log-spaced size bins, activity bins), reported as a percentile within the bin. For density an **analytical configuration-model expectation** is shown as a reference. With member degrees kᵢ in the collapsed simple graph with m edges, the expected internal edge count is E_C = ((Σ kᵢ)² − Σ kᵢ²) / (4m), over members i of C, and the expected density is E_C / (|C|(|C|−1)/2), capped at 1 because the configuration model is a multigraph. The weighted variant replaces kᵢ with strength sᵢ and m with total weight W, under explicit assumptions: the graph is the undirected collapsed graph, parallel edges between a pair are aggregated into one edge whose weight is the summed value (or count, configurable), self-loops are dropped before partitioning and excluded from strength, nodes with zero strength are excluded from the expectation and cannot form a community of their own, and no expectation is computed if W is zero. The weighted expectation E_C^w = ((Σ sᵢ)² − Σ sᵢ²) / (4W) is compared with observed internal weight as a **ratio**, not a capped density, and treats weights as continuous multi-edge counts, which is an approximation. It is descriptive and not a significance test. A time-aware variant that shuffles timestamps within each account's activity profile is a stretch.
- *Why not graph-wide Monte Carlo rewiring in the live path:* (i) null partitions do not correspond to the observed partition, so the null distribution for a given community has to come from whatever Leiden finds in each rewired graph, which is noisy for small communities; (ii) a configuration model has no neighbourhood structure, so every real merchant cluster looks anomalous; (iii) **selection effect:** Leiden maximises modularity, which is defined against exactly this degree-preserving null, so communities are dense relative to it by construction and a p-value against it is anti-conservative. Comparing within size- and activity-matched communities from the same Leiden run cancels the shared selection effect, needs no resampling and is deterministic, which suits live controls. Cost is a secondary reason (affordable at about 2k accounts, but each sample is a rewire plus a Leiden run per resolution). Monte Carlo rewiring remains as an optional offline check on the small set of whether the analytical expectation matches the empirical null.
- *Scores are descriptive:* because the partition is chosen by an optimiser, percentiles rank communities for review; they are not calibrated significance tests. Benjamini-Hochberg control over them is a stretch item and, if built, is described as ranking hygiene, not as proof of significance. Stability across resolutions and seeds is reported either way.
- *Role:* communities are **investigation regions**, not a standalone laundering detector. We **validate** them by measuring what fraction of each **region-shaped** planted typology (cycles, chains, scatter-gather, coordinated structuring) falls inside one flagged community, the false-positive rate among legitimate communities, and stability across resolutions and seeds. Star-shaped fan-in networks are excluded from this metric and reported separately as "expected low, owned by the mule detector".
- *Edge cases:* a large legitimate merchant ecosystem can have high velocity, so it is judged against matched baselines; small and large communities are not compared directly; a tiny dense community such as a 5-node ring falls under the minimum size and is left to the structure detectors.

### 20.4 Base risk and reason codes

- Weighted rules combine features and detector findings (cycle and chain membership are strong evidence). Weights are hand-set starting points, exposed as parameters.
- Every rule that fires adds a **templated reason code filled with real numbers**, for example "96% of inflow forwarded rapidly; median hold 4 min (4 to 19 min across attribution methods); in 2 time-ordered cycles".
- Context adjustments (merchant, payroll, processor) down-weight accounts when attributes are available. The evaluation also runs **without** these attributes to show how much depends on them.
- Unattributed flow adds no risk (19.2). Attribution-sensitive findings are marked as such.

### 20.5 Exposure (risk propagation)

A suspicious account does not make every connected account suspicious. Victims, merchants receiving from a suspicious customer, bank intermediaries and payroll accounts paying an employee who later sends to a suspicious account must not be contaminated. A low coefficient alone does not solve this.

- **Exposure is separate from behavioural suspicion** (base risk). Base risk is a floor and neighbours can only raise priority, never dilute base risk.
- **Directional, named by the direction of the money (review item 3):** `outflow_exposure` means the account **sent** funds to flagged accounts (it could be a scam victim, a placement source seeding a cycle, or a payer of an unwitting merchant). `inflow_exposure` means the account **received** funds from flagged accounts (it could be a cash-out beneficiary, an unwitting merchant or a counterparty of a mule). They are tracked and shown separately, and neither name asserts a role. The words upstream and downstream are not used in schema, API or UI: they are ambiguous (the sender is upstream of the recipient, so "exposure from upstream" can be read either way) and in AML usage upstream means the source of funds. *Why:* direction of money is observable; victimhood and guilt are not.
- **Proportional, with an exact definition (review 6, section 29.8):** for account v over the evaluation window [t0, t1], let E_out(v) be its completed outgoing transfers and E_in(v) its completed incoming transfers, excluding linked refunds and reversals and self-transfers. Each transfer e gets weight ω_e = a_e · 0.5^((t1 − t_e) / h), with a_e the net settled amount (gross minus any part restored by a linked reversal, 19.4) and h the decay half-life (default 7 days). Let F be the flagged set (accounts whose final base risk is at or above the flag threshold) and r_j the base risk of counterparty j if j is in F, otherwise 0. Let κ_j in (0, 1] damp known commercial or intermediary counterparties (default 0.5, otherwise 1). With strength λ (default 0.4):
  - `outflow_exposure(v)` = λ · Σ over e in E_out of ω_e κ_j r_j / Σ over e in E_out of ω_e, with j the receiver; 0 if the denominator is 0.
  - `inflow_exposure(v)` = the same over E_in, with j the sender.
  - Both lie in [0, λ]. The denominator is **all** value moved in that direction in the window, so exposure is the value-weighted share of activity involving flagged counterparties, never absolute volume and never a count of counterparties.
  - **Depth and recurrence (review 3, section 30.4).** Base risks r_j are normalised to [0, 1]. Depth D is 1 by default and at most 2; **config validation accepts only D = 1 or D = 2** (review 4, section 31.4), so depth is a two-value setting and never a free integer in the config, API or dashboard. For each direction dir (out or in) separately, set E_dir^(0)(j) = 0 for every account and, for k = 1 to D:
    - Counterparty risk at depth k: ρ_k(j) = r_j if j is in F, otherwise E_dir^(k−1)(j) (same direction only).
    - E_dir^(k)(v) = λ · Σ over e in E_dir(v) of ω_e κ_j ρ_k(j) / Σ over e in E_dir(v) of ω_e, with j the counterparty of e; 0 if the denominator is 0.
    - Final E_dir(v) = the maximum over k = 1 to D of E_dir^(k)(v), taken independently per direction. Across rolling windows the dashboard shows the maximum.
  - **Rules:** (1) E^(k) reads only the completed snapshot E^(k−1) of all accounts, never values of the same iteration, so processing order cannot matter. (2) A flagged counterparty contributes its base risk at every depth, never its exposure. (3) `outflow_exposure` follows outgoing edges only (v sent to j, j sent to k) and `inflow_exposure` incoming edges only; the two never read each other. (4) All depths use the same window, decay anchor t1 and weights ω_e. The recurrence is relationship-level, not time-respecting: it does not check that j's transfer to k came after v's transfer to j (stated in 27).
  - **Properties (tested):** (a) 0 ≤ E^(k)(v) ≤ λ at every depth. (b) E^(k) ≥ E^(k−1) for every account, so the maximum equals E^(D); it stays in the definition for clarity. (c) No echo: the iteration count is D, there is no run to convergence, and a flagged account's exposure never feeds anything, so a cycle cannot amplify itself. (d) If no direct counterparty of v is flagged, E_dir(v) ≤ λ².
  - **Tests:** a cycle of non-flagged accounts with no flagged neighbour gives 0 at every depth; v sends to j and j sends to flagged k (r = 0.8) with λ = 0.4, κ = 1 and single edges: E^(1)(j) = 0.32, E^(1)(v) = 0, E^(2)(v) = 0.128, within λ² = 0.16; every counterparty flagged with r = 1 and κ = 1 gives exactly λ at every depth; v and j send to each other and j also sends to k, equal weights: E^(1)(j) = 0.16, E^(2)(v) = 0.064 and E^(2)(j) = E^(1)(j) (no echo); random graphs with cycles satisfy (a) to (d), give identical results under row shuffles, and leave `outflow_exposure` unchanged when only incoming edges are altered.
- **Bounded:** depth capped at 1 to 2 hops, time decay applied, and edges to known commercial or intermediary accounts damped.
- **Never decisive:** propagated risk alone never flags an account as suspicious; it reorders and annotates.
- **Visible trade-off:** the ablation reports both ranking lift and the added false positives from propagation. The strength (default modest, around 0.3 to 0.5) is a dashboard control.

### 20.6 Alert consolidation (findings to alerts)

A single network can trigger several detectors at once (for example two cycles, a chain, a mule aggregator and a flagged community). Showing an investigator five alerts for one network is a poor experience and distorts alert metrics.

1. Each detector emits **findings** with account and transaction membership sets.
2. Findings are linked if they share **transactions**, or share **at least two non-hub accounts that make up at least a configurable fraction (default 0.5) of the smaller finding's accounts** (overlap coefficient |A∩B| / min(|A|,|B|)). Accounts with very high degree, or with commercial or intermediary context, never link findings on their own. *Why:* merging through a single busy account would fuse unrelated legitimate networks. The overlap coefficient is used instead of Jaccard because Jaccard is size-asymmetric: a 3-account cycle inside a 30-account mule cluster has Jaccard 0.1 but overlap coefficient 1.0 and is the same case, while two 30-account findings that share two accounts have overlap coefficient 0.07 and should stay separate (review item 5, section 28.7).
3. **Compatibility check (review 4, section 29.6).** An account-overlap link from step 2 also requires both of the following; a link through shared transactions is flow-continuous by definition and needs only the temporal test.
   - **Temporal compatibility:** the findings' active intervals (first to last member transaction) overlap or lie within a gap G of each other (default the larger of the two detectors' windows).
   - **Flow continuity:** they share a transaction, or a shared non-hub account s through which attributed value flows from a transaction of one finding to a transaction of the other (via slice provenance, in either direction) within G.
   Account overlap alone never links findings, and shared accounts that are only peripheral or context members do not count. *Why:* overlap says accounts coincide, not that money flowed between the findings.
   Links are applied one at a time to a set of components in a fixed order: shared-transaction links first, then the linking pair's **bridge value** descending, then overlap coefficient descending, then finding id. Strong links therefore build each network before a weak link between networks is judged. A link inside one component changes nothing. A link between two different components P and Q is accepted only if the **component-level acceptance test** passes (review 3, section 30.3):
   - *Pairwise check:* the temporal and flow-continuity checks above apply to the **linking pair** of findings. They are not required of every pair across P and Q, because the ends of a genuine layering chain share nothing and an all-pairs rule would split real chains.
   - *Span:* the merged component's active interval (first to last member transaction) must not exceed the cap (default 4 times G).
   - *Bridge materiality:* bridge_value(P, Q) = the total net settled amount of the distinct transactions shared by P and Q plus the distinct slices whose provenance runs from a transaction of one to a transaction of the other through a non-hub, non-context shared account, each counted once. The merge is accepted only if bridge_value ≥ β · min(V(P), V(Q)), with β default 0.2 and V(X) the total net settled amount of X's distinct member transactions. Nested findings pass (a 3-cycle inside a 30-account cluster shares all of its own value); one small flow between two large networks fails.
   - *Compaction interaction (review 4, section 31.3):* a compacted or `residual` slice is not path evidence and never counts toward bridge_value, so compaction can never create a merge. To make a compaction-caused split visible, compute `compacted_bridge_amount(P, Q)` = the amount of compacted or `residual` slices held at non-hub, non-context shared accounts whose hop-timestamp range lies within G of a transaction of P and of a transaction of Q, each counted once. If bridge_value fails the β test but bridge_value + `compacted_bridge_amount` would pass it, the pair stays split (the decision is unchanged) and both alerts carry `merge_uncertain_compaction` in `related_alerts`. `compacted_bridge_amount` is an upper bound used only for this flag. The number of flagged pairs is reported per run.
   - *One decision per pair:* the decision is made once, on the first link between P and Q, counting every candidate link between them, and applies to all of them. A rejection is final for the run, so the result does not depend on later growth, and the findings keep their `related_alerts` references.
   Findings blocked from merging stay separate alerts and carry a `related_alerts` reference, so the investigator still sees the connection. Transitivity is kept only along links that pass the check, because a genuine layering chain is a sequence of overlapping findings whose ends may share nothing.
4. Connected components of the accepted links form **alerts**. Each detector's evidence remains a separate **child finding** the investigator can expand. An alert gets one priority (member risk, suspicious value moved, speed, victims or entry points).
4. Community findings attach as context and are not merge triggers.
5. Safeguard (our addition): if consolidation produces an alert above a configured size, it is shown as a region containing separately ranked sub-alerts instead of one giant alert.
6. The evaluation measures **both findings and consolidated alerts** (section 23).
7. **Acceptance test:** a planted 15-account ring that yields six cycles, twelve chains, a fan-in cluster and a flagged community must come out as **one alert** with those as child findings (alerts per planted network = 1). Consolidation sits after exposure because alert priority uses member risk and exposure.
8. **Unrelated-network test:** two planted networks that both pay the same legitimate intermediary (a merchant or processor, excluded from linking as a hub or commercial account), with no attributed flow between them, must come out as **two alerts**, and neither alert may contain the other network's accounts.
9. **Chain-span test:** three findings A, B, C where A and B and B and C pass the check but A and C are far apart in time must not collapse into one alert once the span cap is exceeded; they stay separate with `related_alerts` references.
10. **Weak-bridge test (review 3):** two planted networks, each consolidating into its own alert, joined by one small flow (under 5% of the smaller network's value) through a shared account that carries no commercial or hub attribute, so it is not excluded as a hub. The pairwise check passes and the span is within the cap, yet the result must be **two alerts** with `related_alerts` references. A genuine layering chain whose adjacent findings carry at least β of the smaller side's value must still merge into one alert. Run with and without context attributes.
11. **Compaction-bridge test (review 4):** a planted fan-in network whose hub is pushed past the fragment limit by lowering the limit in the test config must come out as separate alerts that carry `merge_uncertain_compaction`, never as a silent split, and the same network with the default limit must still come out as one alert.

### 20.7 Three scores

- **Base Risk:** this account behaves suspiciously.
- **Exposure Risk:** this account is connected to suspicious accounts, split into `outflow_exposure` (sent funds to flagged accounts) and `inflow_exposure` (received funds from flagged accounts). The account may be a victim, an unwitting intermediary or a merchant, and equally a beneficiary or a placement source; the name does not assert which.
- **Investigation Priority:** combined, used for ranking. The UI always shows exposure as exposure, never as guilt.

## 21. Role of ML

Detection is mostly **rules and graph algorithms**; ML plays a small supporting role.

- **Detection:** deterministic time-respecting searches, flow attribution, pattern detectors, Leiden. These find structures and produce reason codes.
- **Base risk:** weighted rules, each mapped to a reason code.
- **Isolation Forest (the only ML):** unsupervised on the account features (log-transformed or rank-normalised because features are heavy-tailed). Used as a candidate route, a supporting baseline in the ablation, and optionally a small additive term. It detects accounts that look unusual, not networks that are suspicious, so it is **not** presented as the main comparison; the meaningful baseline is the non-ML rule baseline in section 23.
- **Why not XGBoost / LightGBM in the ablation:** they are supervised and would need the planted labels. Optional: a LightGBM **upper bound** trained on one generator seed and typology setting and tested on a different seed and parameters, labelled clearly as a reference ceiling and not part of the product.
- **Why not diffusion or CNN:** cycle finding is a deterministic constrained search, not denoising; graphs lack the grid structure CNNs assume. A time-aware GNN is the natural learned extension (future work).

## 22. Data flow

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

Expensive stages (attribution through consolidation) are cached by parameter set. Cheap stages (base score, exposure, threshold) run live. The dense `account_idx` is assigned at the validate step (19.2) and used by every later stage; `account_id` returns only in FastAPI serialization. Large-set runs and the LIFO job are offline (18.6).

## 23. Evaluation design

- **Four levels plus alert level, reported per typology, never one blended number:**

| Level | Question |
|---|---|
| Account | Did the system identify the involved accounts? |
| Transaction | Did it identify the suspicious transfers? |
| Network | Did it identify the correct connected group? |
| Ranking | Did the important networks land near the top of the queue (precision@K, rank of each planted network)? |
| Alert | Did the investigator get a usable alert? See below. |

- **Alert-level metrics.** *Why:* a detector could find 80% of planted accounts but split one network into ten alerts; account recall would look good while the investigation experience is poor. Report alerts per planted network, networks correctly consolidated, duplicate alerts, average unrelated accounts per alert, whether the collector or central intermediary was identified, and whether the correct transaction paths (edge-level overlap on the reconstructed path) were recovered. Jaccard overlap is reported as **one** metric only: a correct collector and main path with a few missed peripheral accounts is still a useful alert. Findings and consolidated alerts are both evaluated.
- **Network matching protocol (review 5, section 29.7), fixed before any result is viewed.** Thresholds live in a versioned `eval_protocol` file committed before the first evaluation run. Changing them afterwards creates a new protocol version, and results are then reported under both. Ground truth marks, for each planted network, its accounts, its path transactions, its **anchors** (the collector or central intermediary; for a cycle, all member accounts; for a chain, origin and destination) and its decoy status.
  - **Per alert and planted network:** account recall (planted accounts in the alert / planted accounts), **purity** (planted accounts of that network in the alert / accounts in the alert), anchor recovery (all anchors present) and path recovery (planted path transactions recovered / planted path transactions).
  - **Success tiers, reported as separate nested rates, never one blended number:** L0 touched (at least one planted account); L1 anchor found; **L2 network match, the primary true positive** (account recall at least 0.6, purity at least 0.5, all anchors found, path recovery at least 0.5); L3 strong match (0.9, 0.8 and path recovery 0.8).
  - **Worked cases:** 12 of 20 accounts including the collector and most of the path passes L2. An alert with the collector plus 40 unrelated merchants fails L2 on purity and is reported as L1 diluted. Collector identification is also reported independently of L2.
  - **Assignment:** each planted network gets at most one **primary alert** (highest path recovery, then purity, then alert id). Further alerts that touch the same network (an anchor found or account recall at least 0.2) are **duplicates**. An alert touching two or more planted networks is primary for at most one (the one with the greatest path recovery); for the others it is counted as an **over-merge** and they count as missed as separate networks. Alerts matching no planted network are false positives, or decoy hits if they match a decoy. The ranking metric uses primary alerts only.
  - **Findings** are matched separately: a finding matches a planted structure of the same typology if transaction-set Jaccard is at least 0.5.
- **False-positive alerts per 1,000 legitimate accounts**, with the denominator stated.
- **Recall waterfall** per typology: planted accounts retained after (1) the full dataset, (2) graph pruning, (3) candidate generation per route, (4) structural search and detectors, (5) consolidated alerts. Search-completeness fields (20.3) show where truncation caused a miss. The gated-vs-ungated experiment (20.2) is reported alongside it. *Why:* if a planted network is missed, we must know where it disappeared.
- **Ablation with meaningful baselines:** (a) a non-ML rule baseline using amount and frequency, inflow/outflow volume, account velocity and basic fan-in/fan-out, optionally with Isolation Forest as a supporting arm; (b) plus temporal flow features and detectors; (c) plus graph structure and communities; (d) plus exposure propagation. Report incremental lift at each step and the false-positive cost of propagation.
- **Decoy check:** how many decoys flagged and downgraded, including the harder overlapping decoys, with and without merchant/processor flags.
- **Robustness and generalisation:** jittered, low-and-slow, extra-hop and out-of-spec variants; degradation curves against generator parameters; held-out generator configurations and unseen typology combinations. **These are the headline numbers**; in-spec results are a smoke test, and the blind-injector typology (19.1) is reported separately.
- **Community validation:** fraction of each region-shaped typology (cycles, chains, scatter-gather, coordinated structuring) inside one flagged community, with star-shaped fan-in networks excluded and reported as owned by the mule detector; stability of the null-model threshold across datasets, resolutions and seeds; false-positive rate among legitimate communities.
- **Attribution sensitivity:** how many findings change under LIFO (offline job; pro-rata only if built).
- **Attribution comparison (review 4, section 31.5):** on planted chains and cycles with known path transactions, compare a **naive temporal join** (each outflow matched to every earlier inflow of the same account within the window, no lot consumption, no provenance) against FIFO with provenance. Report path-transaction recovery, false-path rate (reported paths not in the planted path) and origin recovery for multi-hop paths, per typology. It is reported separately and is never part of the four-arm ablation or averaged into other numbers. *Why:* it gives a measured answer to why flow attribution beats a join, using the path transactions that ground truth already holds.
- **Alert stability:** how much alerts change under small parameter variations (stretch).
- **Sensitivity and runtime:** results versus time window and thresholds; runtime per stage per data size.
- **External benchmark evaluation (amendment A1, section 32).** The IBM AMLworld synthetic data (HI-Small as main, LI-Small as secondary) is the main evaluation and runs in the offline tier. The generator remains for the live demo, the decoy check, lifecycle rows, structuring and the blind injector. Every reported number names its dataset. The following rules are written into the versioned `eval_protocol` file **before any IBM result or label is viewed**:
  - **Pattern mapping.** IBM models eight patterns: fan-out, fan-in, gather-scatter, scatter-gather, simple cycle, random, bipartite and stack. Each gets exactly one entry in the protocol: a named detector or `out of scope`. Cycle maps to the circular detector, fan-in to the mule and aggregator detector, and scatter-gather to the scatter-gather detector. Fan-out and gather-scatter have no dedicated detector in section 20, so the protocol names the nearest detector for each (for example the layering chain or scatter-gather) or declares it out of scope. Random, bipartite and stack are declared **out of scope**. Structuring is not an IBM pattern and is evaluated on the generator only. *Why:* without a prior mapping, patterns the system was never built for silently cap recall, or get dropped after the fact.
  - **Not-targeted row.** Recall on out-of-scope patterns is reported in a separate "not targeted" row, never in the headline and never hidden.
  - **Split and tuning.** A temporal split is fixed before any label is viewed. The default policy is **no tuning on IBM data**: every parameter is the hand-set default frozen in the protocol file, consistent with the rule above. An exception must be declared in the protocol beforehand: the named thresholds are tuned on the early period only, with an embargo gap at the split at least as long as the longest detector window (so patterns straddling the split cannot leak), and results are reported on the later period only. *Why:* public labels invite tuning, and the same data would then grade the tuned system.
  - **Leakage.** No feature, weight or threshold in the product is derived from IBM labels. The pipeline is label-free and detects retrospectively over the whole window, so using future context inside that window is legitimate. The claim is therefore retrospective detection, not early warning. Scores are computed on the full graph and reported for test-period transactions. Any supervised or tuned component added later must build its features with strict time cutoffs and must not use neighbour risk derived from labels.
  - **Report order.** Transaction level and pattern level first, then network level (L0 to L3), then account level. "Account appears in a laundering row" is a weak label, because laundering patterns run through ordinary accounts, so it is secondary and labelled as such.
  - **Transaction-level projection.** A transaction counts as predicted laundering if it belongs to a finding inside a flagged alert. Its score is the highest alert score among the alerts containing it, and 0 otherwise. The projection is defined once in the protocol. Metrics are minority-class precision, recall, F1 and PR-AUC.
  - **Comparability.** Only transaction-level metrics computed on the dataset's published split compare to the literature, and only after the split details are confirmed from the dataset documentation. If the split cannot be replicated exactly, the numbers are reported as not comparable. The L0 to L3 and alert-level numbers have no published counterpart, and the report says so.
  - **Wording.** The data is described as a **synthetic benchmark** and never as real-world data.

## 24. Run management and reproducibility

Every detection execution is a **run** with a `run_id` stored in a DuckDB `runs` table. It links accounts, findings, alerts, evidence and evaluation results to the exact configuration that produced them.

Stored per run: dataset id and schema version, generator seed (if synthetic), detector configuration, attribution method, time window, search-budget settings, software version, enabled pass-2 refinements (18.7), execution timestamp, runtime per stage, and result identifiers.

*Why:* if an investigator asks why an account was flagged at a 30-minute window but not at 60, both runs must be reproducible and comparable. It also makes the cached parameter grid (18.4) and every evaluation number traceable. Evaluation runs additionally store the generator config they used, to enforce the separation in 19.1.

## 25. Edge-case register

| # | Area | Edge case | How it is handled | Where |
|---|---|---|---|---|
| 1 | Attribution | Fungible money; double-counting of inflows or outflows | FIFO lot consumption, each lot consumed once | 19.4 |
| 2 | Attribution | Provenance lost at each hop (C only knows B, not A) | Slices carry origin and path; consuming a lot creates child lots at the receiver | 19.4 |
| 3 | Attribution | Splits and recombinations | Proportional slices, conservation enforced in integer units | 19.4 |
| 4 | Attribution | Outflow exceeds in-window inflow | Unattributed slice, never discarded; opening-balance lot | 19.4 |
| 5 | Attribution | Outflow partly from recent, partly from older funds | Slices preserve proportions across rapid, stale and unattributed buckets | 19.4 |
| 6 | Attribution | Old lots | Stale bucket: counts for balance, not rapid evidence | 19.4 |
| 7 | Attribution | Identical timestamps, nondeterministic runs | Tie-break by transaction id, seeded generator, row-shuffle test | 19.2, 19.4 |
| 8 | Attribution | Hold time across lots that arrived at different times | Amount-weighted average plus median check | 19.4 |
| 9 | Attribution | FIFO is only an assumption; errors compound over hops | LIFO range from the offline job (pro-rata stretch), attribution-sensitive flag, ranges in reason codes when available | 19.4 |
| 10 | Attribution | Provenance depth and memory growth | Parent pointers, depth cap, "older origin" marker flagged as truncated | 19.4 |
| 11 | Data quality | Refund or reversal creating an artificial cycle | Linked by `original_transaction_id`; reversals restore provenance, not a new flow | 19.2, 19.4 |
| 12 | Data quality | Unlinked same-amount return looks like a refund | Treated as an ordinary transfer, scored by cycle signals, stated as a limit | 19.2, 27 |
| 13 | Data quality | Pending, failed, duplicate records | Excluded or deduplicated; conflicts quarantined | 19.2 |
| 14 | Data quality | Timestamps in mixed time zones; late arrivals | UTC canonical; event vs ingest time; late data triggers a re-run | 19.2 |
| 15 | Data quality | Account with missing or inconsistent history | History status per account; unattributed flow adds no risk and is labelled by status | 19.2 |
| 16 | Data quality | Malformed rows, negative amounts, dangling references | Quarantined and counted | 19.2 |
| 17 | Data quality | Float rounding; mixed currencies | Integer minor units; single currency enforced in the demo | 19.2 |
| 18 | Data quality | Cash-outs and other-bank transfers look like dead ends | `counterparty_scope`; dead ends marked as possible sinks | 19.2, 19.3 |
| 19 | Candidates | Mule that holds funds for hours | Wider retention and window bounds, structural candidate route | 20.2 |
| 20 | Candidates | Layering with 60 to 70% retention | Configurable bounds, tested out of spec | 20.3 |
| 21 | Candidates | Occasional suspicious account, or no extreme single feature | Union of behavioural, structural and anomaly routes; unfiltered structure search at demo scale | 20.2 |
| 22 | Candidates | Suspects lost silently at some stage | Recall waterfall per stage and typology | 23 |
| 23 | Detectors | Legitimate cycles (refunds, shared expenses, settlements, related accounts) | Multi-signal scoring, legitimate-cycle decoys, reported as evidence | 20.3 |
| 24 | Detectors | Multiple transfers between the same pair | Separate event edges | 20.3 |
| 25 | Detectors | Duplicate cycle reports | Canonical form, each cycle reported once | 20.3 |
| 26 | Detectors | Search explosion on dense graphs | Pruning, depth limit, search budget; truncation recorded in the result schema | 20.3 |
| 27 | Detectors | Structuring threshold varies by jurisdiction; easy to evade | Configurable threshold plus threshold-free signals | 20.3 |
| 28 | Detectors | Legitimate fixed amounts near common values | Compared with the account's own recurrence history | 20.3 |
| 29 | Detectors | Coordinated structuring across several accounts | Cross-account coordination detection; reported as a pattern, not common ownership | 20.3 |
| 30 | Detectors | Processor that looks like an aggregator | Harder overlapping decoy, with/without flag test, stated as a limit if inseparable | 19.1, 23, 27 |
| 31 | Detectors | Slow supply chains matched as scatter-gather | Speed required | 20.3 |
| 32 | Propagation | Victims touched by suspicious accounts | Exposure kept separate, directional (named by money direction), proportional, never decisive | 20.5 |
| 33 | Propagation | Merchant receiving from a suspicious customer; bank intermediary; payroll to a later-suspicious employee | Proportional exposure, depth cap, decay, damping on commercial and intermediary edges | 20.5 |
| 34 | Communities | Size differences; large legitimate merchant ecosystem | Normalised metrics, null model, regions not verdicts | 20.3 |
| 35 | Communities | Null model ignores volume, activity and timing | Size- and activity-matched baselines, strength-weighted analytical expectation, time-aware variant (stretch) | 20.3 |
| 36 | Communities | Many communities and resolutions tested | Matched baselines compare like with like; scores descriptive; BH over them is stretch; stability across resolutions and seeds | 20.3 |
| 37 | Communities | Merging through hub accounts | Hub down-weighting (not removal), Leiden over label propagation; star networks owned by the mule detector, not by communities | 20.3 |
| 38 | Alerts | One network triggers several detectors | Consolidation into one alert with child findings | 20.6 |
| 39 | Alerts | Consolidation merges unrelated networks through a busy account | Hub and commercial accounts never link findings alone; size safeguard | 20.6 |
| 40 | Evaluation | Generator and detector parameters coincide | Separate configs, wider generator ranges, out-of-spec variants, held-out configs, degradation curves | 19.1, 23 |
| 41 | Evaluation | Account-level metrics hide a poor investigator experience | Four levels plus alert-level metrics and false positives per 1,000 legitimate accounts | 23 |
| 42 | Evaluation | Jaccard penalises a useful alert missing peripheral accounts | Collector and path-recovery metrics alongside Jaccard | 23 |
| 43 | Evaluation | Isolation Forest is a weak, easy comparison | Non-ML rule baseline is the main comparison | 21, 23 |
| 44 | Operations | Cannot explain why a result changed between settings | `run_id` linking config, results and evaluation | 24 |
| 45 | Operations | Uncached parameter set requested live | Clear "configuration not cached" API response | 18.4 |
| 46 | Limits | Low-and-slow schemes | Window sensitivity analysis; stated as a limitation | 23, 27 |
| 47 | Limits | Reading too much into synthetic results | Controlled claim wording, held-out evaluation | 27 |
| 48 | Attribution | Smurfing: many deposits consumed by one outflow breaks per-slice conservation | Node-window conservation for many-to-1 and 1-to-many hops; per-slice only for 1-to-1 | 19.4 |
| 49 | Attribution | Last slice of a FIFO lot is partial | Partial consumption is retention, judged at node-window level | 19.4 |
| 50 | Communities | Star-shaped mule network fragments or vanishes in an undirected partition | Owned by the mule and scatter-gather detectors; excluded from community validation | 20.3, 23 |
| 51 | Communities | Leiden optimises the null it is then tested against | Compare with matched baselines from the same partition; scores descriptive | 20.3 |
| 52 | Communities | Tiny dense communities trivially beat any null | Minimum community size; small structures left to detectors | 20.3 |
| 53 | Propagation | Direction labels read as victim or perpetrator roles | `outflow_exposure` / `inflow_exposure`; no role implied | 20.5 |
| 54 | Evaluation | Shared author makes in-spec results tautological | Out-of-spec and held-out numbers are the headline; blind injector | 19.1, 23 |
| 55 | Evaluation | Ungated structural search hides candidate-route recall loss | Gated-vs-ungated experiment on the demo set; gated-only on the large offline set | 20.2, 23 |
| 56 | Alerts | Small finding inside a large one has low Jaccard; large findings sharing two accounts | Overlap-coefficient link rule; 15-account ring acceptance test | 20.6 |
| 57 | Engines | Id and index mismatch across DuckDB, Polars, igraph, scipy, Numba; igraph subgraph renumbering | Dense `account_idx` from sorted ids; subgraphs carry the global idx attribute | 19.2, 18.2 |
| 58 | Scope | Time lost to the large set and extra attribution variants | Live and offline tiers; cut order | 18.6 |
| 59 | Attribution | Same-timestamp transactions create a fictional money path | Tie groups are unordered; outflows consume only pre-timestamp lots; chaining only as a labelled hypothetical run or with a trusted sequence number | 19.4, 19.2 |
| 60 | Attribution | Reversal restores money that was already forwarded | Reverse outstanding lots only; compensating adjustment for forwarded part; reversal-adjusted and uncertain flags | 19.4 |
| 61 | Attribution | Slice fragmentation defeats the memory bound | Slice and fragment limits; deterministic lossless then lossy compaction; totals preserved; compacted share reported | 19.4 |
| 62 | Graph | Directional exposure computed on an undirected graph | Directed event and collapsed views for exposure; undirected for Leiden only | 5, 19.3 |
| 63 | Metrics | Retention above 1 because opening balance is divided by window inflow | Inflow-cohort retention for detectors; account balance retention as context | 19.4 |
| 64 | Metrics | Hold time includes upstream transit time | Hold time from the lot's arrival at the current account | 19.4 |
| 65 | Alerts | Transitive merging chains unrelated alerts through a legitimate intermediary | Temporal and flow-continuity compatibility check; span cap; related-alert references; unrelated-network test | 20.6 |
| 66 | Evaluation | Ambiguous network match: partial recovery, diluted alert, duplicates, multi-network alert | Pre-registered tiered matching protocol with primary-alert assignment | 23 |
| 67 | Propagation | Two implementations compute different exposure scores | Exact time-decayed value-weighted formula, depth and aggregation rules | 20.5 |
| 68 | Communities | Weighted null undefined for self-loops, parallel edges, zero-strength nodes | Explicit assumptions; ratio not capped density; descriptive only | 20.3 |
| 69 | Performance | Throughput claimed without measurement | Benchmark target including provenance fragmentation | 18.6 |
| 70 | Attribution | Several same-timestamp outflows of one account allocate the same lots in different ways | Aggregate demand, consume once, deterministic cut order, mirror-order `tie_sensitive` check | 19.4 |
| 71 | Attribution | Reversal accounting double-counts funds (restored and adjusted both subtracted, or an adjustment treated as a balance) | Adjustment is a memo; net settled flow = gross − restored; per-reversal identity and worked ledger | 19.4 |
| 72 | Alerts | A weak bridge joins two otherwise unrelated alert components | Component-level acceptance: span cap, bridge materiality, strongest links first, one decision per pair | 20.6 |
| 73 | Propagation | Depth-2 exposure implemented differently, or amplified by cycles | Explicit recurrence; flagged counterparties use base risk; fixed depth; bound and no-echo properties tested | 20.5 |
| 74 | Reversal | Two transfers from the same origin sit in one queue; a reversal cannot tell their lots apart, or compaction blurs which lot belongs to which transfer | Every lot stores `direct_tx_id`; reversal lookup by it; compaction merges slices inside lots only | 19.4 |
| 75 | Alerts | Heavy fragmentation compacts slices, bridge value drops and one network splits silently | Compacted slices never merge alerts; near-misses marked `merge_uncertain_compaction` through `compacted_bridge_amount`; count reported per run | 20.6, 19.4 |
| 76 | Propagation | Depth configured above 2 breaks the bound and no-echo assumptions | Config validation accepts only D = 1 or 2 | 20.5 |
| 77 | Demo | Attribution machinery is invisible to a reviewer | Confidence badge on the trace; naive-join versus FIFO path-recovery comparison; dedicated demo step | 10, 15, 23 |
| 78 | Scope | Custom stateful algorithms consume the build time and starve evaluation | Two-pass implementation tiers, extended cut order, freeze rule | 18.7, 18.6 |
| 79 | Integration | Late frontend work meets mismatched API payloads | Frozen pydantic response models and fixture JSON before the detectors; early FIFO benchmark | 18.5 |
| 80 | Evaluation | Public labels invite tuning, and the same data then grades the tuned system | Temporal split and all parameters fixed in `eval_protocol` before any label is viewed; default no tuning; declared exception tunes on the early period only with an embargo gap; report on the later period | 23, 32 |
| 81 | Evaluation | IBM patterns with no matching detector silently cap recall | Per-pattern mapping or out-of-scope declaration written before results; separate "not targeted" recall row | 23, 32 |
| 82 | Evaluation | "Account appears in a laundering row" is a weak label, because laundering runs through ordinary accounts | Transaction and pattern level first, then network, then account as secondary | 23 |
| 83 | Evaluation | Alert-level numbers presented as comparable to published results | Only transaction-level metrics on the confirmed published split are compared; L0 to L3 marked not comparable | 23 |

## 26. Decision log (what we chose, what we rejected, why)

| Decision | Alternatives and objections | Reasoning |
|---|---|---|
| Network and time over single transactions | Row-level anomaly detection | Laundering makes each transfer look normal; the signal is structure and timing (section 2). |
| No Neo4j | Native graph database | The hard detectors are time-ordered and amount-conserving and do not fit Cypher; it adds sync, licensing and a second query language. |
| DuckDB + Parquet, not PostgreSQL | PostgreSQL as transaction store | An offline analytical prototype needs no server. Postgres only if multi-user investigator state is built. |
| Clear split between DuckDB, Polars and custom Python | Using both engines for everything | Avoids two execution environments and needless conversions; benchmark per step. |
| igraph + leidenalg, not NetworkX | NetworkX, NetworKit | NetworkX is slow and its cycle finder ignores time and amounts. NetworkX also dropped from data generation to avoid a second graph representation. |
| Custom time-respecting search | Library cycle and path algorithms | They do not model event order or amount conservation. |
| Leiden, not label propagation or Louvain | Simpler community methods | Well-connected communities, less merging through hubs. |
| Rules and graph algorithms as the core; Isolation Forest only as support | PyOD or a single anomaly model as the engine | Anomaly models flag merchants and payroll and give no reason codes. Isolation Forest also finds odd accounts, not suspicious networks. |
| Label-free ablation; supervised model only as an optional upper bound | XGBoost / LightGBM in the ablation | Supervised models need the planted labels, violating the no-training-on-planted-labels rule. |
| No diffusion model, CNN or GNN | Denoising and vision analogies | Cycle search is a deterministic constrained search; graphs are not grids; learned graph models need labels. Future work. |
| Two-stage architecture | Redis, Celery, live recomputation | Precomputing expensive stages and running only cheap stages live makes sliders instant without extra infrastructure. |
| Propagation speed not promised | "Millisecond propagation" claim | It depends on iterations, graph size and matrix format; benchmark first. Time-window changes are expensive changes. |
| Three-view graph model | One collapsed graph | A collapsed or undirected graph loses order, amounts and direction. |
| FIFO flow attribution with explicit buckets | Naive temporal join of inflows to outflows | A join double-counts and mis-associates fungible money; FIFO is a reproducible approximation. |
| Cross-hop provenance | Account-local attribution | Without it C cannot know its funds started at A, and multi-hop paths are only temporally adjacent edges. |
| Unattributed bucket with history status; adds no risk | Treating unexplained outflows as suspicious, or discarding them | The funds may simply come from outside the observed data. |
| Amount-weighted hold time | Plain average or median | Portions of one outflow come from lots that arrived at different times. |
| LIFO (offline) and pro-rata (stretch) as sensitivity only | Presenting three reconstructions as equally valid; running all three live | They are assumptions; their disagreement is uncertainty to report. Offline keeps the live path to one attribution, and LIFO costs only a queue-discipline switch. |
| Three candidate routes, unioned | One behavioural pre-filter | A single filter can drop exactly the hard cases the graph should find. |
| Exposure separate, directional, proportional, bounded | A low propagation coefficient alone | A coefficient does not stop victims, merchants and intermediaries being contaminated. |
| Multi-signal cycle scoring; evidence, not proof | Flagging any time-ordered cycle | Refunds, shared expenses and settlements produce legitimate cycles. |
| Size- and activity-matched community baselines with an analytical density expectation; Monte Carlo only offline; FDR as stretch | Raw 95th percentile; graph-wide configuration-model rewiring as the core test | Raw statistics are not comparable across community sizes and activity levels. Rewiring has a partition-matching problem, is the wrong null for clustered commerce, and is the null Leiden already optimised against, so its p-values are anti-conservative; matched baselines cancel the shared selection effect and are deterministic. |
| Configurable structuring threshold plus coordinated detection | Fixed threshold, single collector only | Thresholds are jurisdiction-dependent and easy to evade; coordination across accounts is missed otherwise. |
| Transaction lifecycle fields and linked reversals | Treating corrections as ordinary transfers | They create artificial cycles and distort attribution. |
| UTC, integer minor units, versioned schema, quarantine | Local times, floats, silent dropping | Silent corruption of ordering, sums and counts. |
| Alert consolidation with child findings | One alert per detector finding | Investigators need one network, not five alerts; unconsolidated metrics mislead. |
| Anti-circular generator design; harder decoys | Generating data from the detectors' own assumptions; clean decoys | Otherwise the evaluation is partly predetermined and the decoy test is trivially passed. |
| Four evaluation levels plus alert level; recall waterfall | Account precision and recall only | Account metrics hide poor consolidation and where suspects were lost. |
| `run_id` run store | Ad hoc result files | Results and settings must be reproducible and comparable. |
| React + Cytoscape.js + ECharts, Streamlit fallback; three views first | Larger dashboard scope | Detection correctness matters more than dashboard polish; frontend effort is the main time risk. |
| Docker last | Early containerisation | Deployment is not a detection feature. |
| MLflow dropped | Experiment tracking platform | No trained model; evaluation tables and the `runs` table suffice. |
| LLM summaries optional and non-authoritative | LLM-generated explanations | Reason codes must come from computed evidence. |
| Live demo tier vs offline artefact tier; explicit cut order | Everything interactive at every scale | A hackathon has limited time; the large set and extra attribution variants add no interactive value. Detectors and FIFO stay live because they are the core claim (18.6, 28.1). |
| Conservation measured against the inflow side; per-slice only for 1-to-1 hops, node-window otherwise | Per-slice checks on every hop | A smurfed fan-in is sliced into many pieces, each a small share of the outgoing edge; FIFO also leaves partial last slices (19.4, 28.3). |
| Communities never own star networks; excluded from community validation | Leiden as a general network detector | The undirected projection loses direction and stars have no triangles; the mule detector owns them (20.3, 28.4). |
| `outflow_exposure` / `inflow_exposure` | Upstream and downstream exposure with victim-like labels | Direction of money is observable, roles are not; upstream and downstream are ambiguous (20.5, 28.5). |
| Out-of-spec and held-out results as headline; blind injector | Headline in-spec precision and recall | One author writes both configs, so in-spec results are partly tautological (19.1, 28.6). |
| Gated-vs-ungated candidate experiment | Reporting ungated recall only | Ungated demo-scale search hides what the behavioural route would drop at scale (20.2, 28.6). |
| Consolidation by shared transactions or overlap coefficient, hubs excluded | Jaccard threshold over all pattern instances, communities included | Jaccard is size-asymmetric and community inclusion chains unrelated alerts (20.6, 28.7). |
| Dense `account_idx` node index from sorted ids | Passing string ids between engines | Silent indexing bugs across DuckDB, Polars, igraph, scipy and Numba; sorted assignment keeps the shuffle test valid (19.2, 28.8). |
| Same-timestamp events unordered; no same-instant chaining by default | Ordering by transaction id as if causal | Ids carry no causal meaning, so an id order manufactures or removes paths arbitrarily; the hypothetical run quantifies the cost (19.4, 29.1). |
| Reversals reverse outstanding lots only; forwarded part is an adjustment | Restoring the full original amount to the sender | It creates money that has already moved and corrupts downstream metrics (19.4, 29.2). |
| Hard slice and fragment limits with deterministic, reported compaction | Unbounded slices, or silent truncation | The memory bound must be enforced; total amounts must survive even when paths cannot (19.4, 29.3). |
| Directed event and collapsed graphs for exposure; undirected for Leiden only | Undirected graph as a basis for exposure | Direction of money is what the exposure names assert (19.3, 29.4). |
| Inflow-cohort retention; separate account balance retention; hold time from arrival at the current account | One retention ratio over window inflow; hold time from original transaction time | The single ratio can exceed 1 and mixes history with the window; upstream transit time contaminates hold time (19.4, 29.5). |
| Alert linking requires temporal and flow-continuity compatibility; blocked links become related-alert references | Connected components over overlap links alone | Overlap does not show money flowed between findings; legitimate intermediaries chain unrelated networks (20.6, 29.6). |
| Pre-registered, tiered network matching protocol | Ad hoc or single binary matching | Without fixed rules the same outcome can be scored either way; thresholds could drift toward the result (23, 29.7). |
| Exact exposure formula | Descriptive definition only | Two implementations must produce the same score (20.5, 29.8). |
| Tie-group outflows: aggregate demand, consume once, cut contiguously in (destination idx, amount, id) order, mirror-order check | Each outflow consuming the queue head independently; pro-rata split of every slice | Independent consumption double-counts lots; pro-rata multiplies slices against the 64 and 512 limits; the mirror check flags only real dependence (19.4, 30.1). |
| Adjustments are memo entries; net settled flow = gross − restored | Subtracting restored and adjusted from flow; adjustment added to balances | Either reading shows the money both back at the sender and still downstream; the memo keeps lots conserved and history immutable (19.4, 30.2). |
| Component-level acceptance for merges (span, bridge materiality, strongest links first) | All-pairs compatibility; span cap alone | All-pairs splits genuine layering chains; span alone lets a weak bridge join unrelated networks (20.6, 30.3). |
| Exposure as a fixed-depth recurrence over the previous snapshot, flagged counterparties at base risk | Prose description; iterate to convergence | Fixed depth makes the bound and absence of cycle echo hold by construction, and two implementations agree (20.5, 30.4). |
| Lots store `direct_tx_id`; reversals find lots by it; compaction never merges lots | Looking up by origin account or root origin | Two transfers from one origin are indistinguishable in a queue otherwise, and merged lots would lose arrival time (19.4, 31.2). |
| Compacted slices never count toward bridge value; near-misses flagged `merge_uncertain_compaction` | Pro-rata temporal estimate of compacted bridge value | An estimate invents path evidence and makes alert boundaries depend on a guess; a flag keeps the split visible and measurable (20.6, 31.3). |
| Depth validated to 1 or 2 | Free integer depth | The bound proofs and numeric tests assume a fixed small depth (20.5, 31.4). |
| Attribution confidence badge, demo step and naive-join comparison | Leaving attribution as a backend detail | The attribution is the strongest differentiator and must be visible and measured (10, 15, 23, 31.5). |
| Two-pass implementation tiers with an extended cut order | All refinements as must-have; deleting the refinements | Keeps every design and the invariants, but protects the core claim and the evaluation from build-time risk (18.7, 31.1). |
| Contract-first API with fixtures and an early FIFO benchmark | Dashboard built last against a finished API | Avoids payload mismatch in the final hours and tests the performance targets while they can still change the plan (18.5, 31.6). |
| IBM AMLworld (HI-Small main, LI-Small secondary) as the main evaluation; generator kept for the live demo, decoys, lifecycle rows and structuring | Generator-only evaluation | External labels remove the objection that the system graded itself on its own generator (23, 32.1). |
| Per-pattern mapping or out-of-scope declaration written before any IBM result | Mapping after viewing results | Prevents unbuilt patterns from silently capping recall or being dropped after the fact (23, 32.1). |
| No tuning on IBM data by default; any exception declared in advance, tuned on the early period with an embargo gap | Tuning on the whole labelled set | Keeps the evaluation honest and matches the spec's fixed-parameter rule (23, 32.1). |
| Leakage rule applies to supervised or tuned components; the main system is label-free and retrospective | A blanket restriction on using future context | The pipeline uses no labels, so future context inside the window is legitimate; the honest fix is the claim wording (23, 32.1). |
| Transaction-level projection defined once; comparison to the literature only on a confirmed published split | Ad hoc projection and implied comparability | Makes the headline reproducible and stops a false comparison claim (23, 32.1). |

## 27. Claim wording and limitations

**Claim to make in the demo:** the system demonstrates explainable detection of predefined suspicious transaction-network patterns in synthetic data, on our own generator and on the IBM AMLworld synthetic benchmark. Detection is retrospective over a time window, not early warning. Its real-world performance requires validation against appropriately governed financial datasets and investigator feedback.

Additional limitations (to state alongside section 13):

- **Flow attribution and provenance are analytical reconstructions under FIFO**, not evidence of the real source or ownership of funds; reported ranges show the uncertainty and widen over hops.
- **Cycles, chains, communities and coordinated patterns are evidence for review, not proof of laundering or of common ownership.**
- **Unlinked refunds** that return the same amount look identical to independent transfers.
- **Some decoys may remain indistinguishable** from planted typologies without KYC or merchant context, notably a processor that overlaps an aggregator.
- **Hand-set weights and thresholds** are starting points, and normalisation and null-model thresholds need re-checking on new datasets.
- **Truncated searches** (depth and budget limits) are reported in the result schema, not hidden.
- **Late-arriving data** requires a re-run; streaming is future work.
- **Single currency** in the demo.
- **Community scores are descriptive**, not calibrated tests: the partition is chosen by an optimiser, so matched-baseline percentiles rank communities for review and do not prove significance.
- **Communities do not find star-shaped networks**; that is the mule detector's job and its recall is reported separately.
- **Exposure names state the direction of money only** and say nothing about role.
- **Large-set results are offline and gated only**; there is no ungated ceiling at that scale, so they are lower-confidence than demo-set results.
- **Same-timestamp events carry no order**, so a genuine instantaneous forward can be missed by default; the hypothetical sensitivity run measures this and is never headline.
- **Reversal handling follows assumed source semantics**; a different institution's rules can change which part is restorable.
- **Compaction loses path detail** under heavy fragmentation; the reported compacted share and `path_uncertain` flag show where.
- **Alert consolidation thresholds, match tiers and decay parameters are starting points**, fixed in the protocol file before results are viewed.
- **Tie-group allocation order is a convention**, not evidence of which outflow the funds served; the mirror-order check flags where it matters but cannot resolve it.
- **Depth-2 exposure is relationship-level, not time-respecting**, so it can overstate when the second transfer predates the first.
- **The bridge materiality fraction (β) is a starting point**, fixed in the protocol file before results are viewed.
- **Compacted flow never merges alerts**, so heavy fragmentation can leave one network as several alerts; such pairs are flagged `merge_uncertain_compaction`, not resolved.
- **Pass-1 implementations omit some refinements** (18.7), so a run without Level 2 compaction loses more path detail and one without the mirror check cannot flag `tie_sensitive`; each run records which refinements were enabled.
- **The attribution-confidence badge shows a LIFO range only when the offline sensitivity table exists** for that `run_id`.
- **The IBM benchmark is synthetic too**: it removes the self-grading objection but does not validate real-world performance, and it is always called a synthetic benchmark.
- **Alert-level and L0 to L3 numbers are not comparable to published results**; only transaction-level metrics on a confirmed published split are, and the report states which case applies.
- **Out-of-scope IBM patterns (random, bipartite, stack, and any pattern without a named detector) are not targeted**; their recall is reported separately and is expected to be low.

## 28. External review and response (review log)

An external review raised six criticisms (some with sub-points). Each was tested against the spec as it stood. The rule for the verdict: a criticism is **accepted** if it exposes a real defect, an ambiguity, or a risk the team can remove cheaply; it is **defended** if the spec already handles it or the proposed fix would be worse; most are **partly accepted**, because the criticism is right about the risk but wrong or imprecise about the cause. Every accepted change is written into the relevant section above and into the register (25) and decision log (26); this section records the reasoning so the choices can be defended in front of judges.

| # | Criticism | Verdict | Main change | Where |
|---|---|---|---|---|
| 1 | Scope bloat will kill the demo | Accepted in substance; detectors stay | Live demo tier vs offline artefact tier; large set and LIFO offline; pro-rata stretch; explicit cut order | 18.6, 19.1, 19.4, 14 |
| 2A | Degree-preserving Monte Carlo null model is slow and noisy | Partly accepted; the proposed formula is wrong | Matched baselines primary; analytical expectation as reference; Monte Carlo offline; FDR to stretch; minimum community size | 20.3 |
| 2B | FIFO slicing breaks smurfing conservation | Partly defended; ambiguity accepted | Conservation granularity table: per-slice for 1-to-1, node-window otherwise | 19.4 |
| 2C | Undirected Leiden destroys asymmetric flows and stars | Mostly defended; conclusion accepted | Communities explicitly never own star networks; excluded from community validation | 20.3, 23 |
| 3 | Upstream/downstream exposure labels are semantically unsafe | Accepted | `outflow_exposure` / `inflow_exposure`; no role implied | 20.5, 20.7, 8 |
| 4a | Structural tautology between generator and detector | Accepted | Out-of-spec and held-out numbers are the headline; blind injector | 19.1, 23, 11, 15 |
| 4b | Candidate recall masking | Partly accepted | Gated-vs-ungated experiment | 20.2, 23 |
| 5 | No subgraph deduplication step | Defended (factually already present); refinements accepted | Overlap-coefficient link rule; 15-account-ring acceptance test | 20.6 |
| 6 | Engine handoff friction | Accepted | Dense `account_idx` node index table | 19.2, 18.2, 17 |

### 28.1 Scope bloat (criticism 1): accepted in substance

**What was claimed.** The spec lists too much (two data scales, six detectors, three attribution engines, four evaluation levels, a seven-library stack and a full dashboard). A hackathon team will spend its time on generator edge cases and frontend wiring and have nothing left for evaluation. Proposed fix: enforce 18.5, drop the million-row set from the live path, run LIFO and pro-rata only offline.

**What we found.** Part of the fix already existed: 18.5 had a build order with three essential views first, section 14 had Must/Should/Could tiers, and section 17 says to prefer a small, clear demo. But three things were genuinely missing. Nothing said the large dataset is non-interactive, the attribution description put LIFO and pro-rata in the pipeline diagram as if they ran every time, and the Must-have list was long enough that "enforce 18.5" was not actionable.

**Verdict and reasoning.**
- *Large set offline: accepted.* The live controls (two-stage architecture, 18.4) only need the small set. A million-row run produces one thing the demo needs, a runtime scaling chart, and that is a static artefact. Making it offline removes a whole class of failure (memory, slow live recompute, long cache builds) at no cost to the argument.
- *LIFO offline: accepted.* LIFO is the same global pass with the lot queue consumed newest-first, so it is a queue-discipline switch. Running it once per `run_id` as a script is enough to populate the attribution-sensitivity metric and the reason-code ranges.
- *Pro-rata: cut further than the review asked.* Splitting every lot proportionally multiplies slices and is the hardest variant to keep inside the memory bound set in 19.4. It becomes a stretch item. Two methods (FIFO plus LIFO) already bracket the uncertainty well enough to show that attribution is an assumption.
- *Pushback: FIFO and the six detectors stay in the live path.* The review does not ask to remove them, and they should not go. FIFO attribution with provenance is the core claim (path reconstruction rather than temporally adjacent edges), every detector's conservation check reads from it, and one pass over 100k transactions is expected to take seconds (a benchmark target, see 29.8). What was cut is **surface area**, not the central idea.

**Changes.** New 18.6 (live vs offline table, rules, cut order); 19.1 large set marked offline; 19.4 attribution-uncertainty paragraph rewritten; priorities in 14 updated; 16 open decision on data size resolved; edge-case rows 9 and 58; decision-log rows.

### 28.2 Community null model (criticism 2A): partly accepted, formula corrected

**What was claimed.** Degree-preserving rewiring plus Leiden at several resolutions is expensive (O(R·E) per resolution) and noisy for small communities; a 5-node ring will always beat a random rewiring and a 400-node regional merchant cluster will always lose to a configuration model because commerce is clustered. Fix: skip Monte Carlo and compare against an analytical expectation, quoted as (Σ kᵢ²) / (4m|C|²), or against size-binned baselines.

**What we found, point by point.**
- *Cost is overstated at demo scale.* At about 2k accounts a rewire plus a Leiden run is seconds, so cost alone would not justify the change. We do not rest the decision on cost.
- *The quoted formula is incorrect.* Under the configuration model the expected number of edges between i and j is kᵢkⱼ/(2m). Summing over pairs inside C gives E_C = ((Σ kᵢ)² − Σ kᵢ²) / (4m), where the second term removes self-pairs, and the expected density is E_C divided by |C|(|C|−1)/2. The review's expression has Σ kᵢ² where (Σ kᵢ)² belongs, and the wrong power of |C|. The spec now carries the corrected expression, with a cap at 1 for hub-heavy communities (the configuration model is a multigraph and can exceed 1), and a strength-weighted variant (kᵢ → sᵢ, m → total weight W).
- *The deeper problems are ones the review did not state, and they are the real reasons for the change.* (i) Null partitions do not correspond to the observed partition, so a null distribution for "this community's density" must come from whatever communities Leiden finds in each rewired graph, which is noisy and hard to match for small communities. (ii) A configuration model has no neighbourhood structure, so it is the wrong null for clustered commerce, which the review is right about. (iii) **Selection effect:** Leiden optimises modularity, which is defined against exactly this degree-preserving null, so communities are dense relative to it by construction. A p-value against that null is anti-conservative.

**Verdict and reasoning.** The primary comparison becomes **size- and activity-matched baseline communities taken from the same Leiden partition**: because every community was selected by the same optimiser, comparing like with like cancels the shared selection effect, and it needs no resampling, so it is deterministic and suits live controls. The corrected analytical expectation is a reference value shown beside it. Monte Carlo rewiring is kept only as an optional offline check on the small set (does the analytical expectation match the empirical null?). Scores are therefore **descriptive ranking scores, not calibrated significance tests**; Benjamini-Hochberg control over them moves to stretch rather than being a core claim, because FDR over uncalibrated p-values would look rigorous without being so.

The 5-node ring is not a counter-example to the design: communities were never meant to detect it (20.3 already says communities are regions, not a standalone detector). A **minimum community size** (default 8) is added so tiny dense structures are left to the structure detectors.

**Changes.** 20.3 community block rewritten; 7.6, 14, 23, 25 (rows 35, 36, 51, 52), 26, 27 updated.

### 28.3 FIFO slicing and smurfing (criticism 2B): partly defended, ambiguity accepted

**What was claimed.** A mule that receives ten 900 deposits and sends one 8,800 wire gets an outflow sliced into ten FIFO pieces (nine of 900, one of 700). A layering check of the form attributed_amount ≥ 0.80 × prev_edge_amount fails every incoming edge because each is about 10% of the wire. Fix: per-slice conservation only for 1-to-1 hops; node-window conservation for fan-in and scatter-gather.

**What we found.** The failure depends on dividing by the **next outgoing edge**. The spec's own metrics were inflow-relative (retention = remaining balance / inflow value; pass-through share = rapid-attributed outflow / inflow value), and read inflow-relative, each smurf slice is 100% of the deposit it came from (900/900), not 10%. So the claimed failure does not follow from the spec's metrics. However, 19.4 only said "value conserved uses attributed amounts" and never fixed the **denominator or the granularity**, so an implementer could easily pick the wrong one. And there is a second problem the review did not mention: FIFO leaves the last lot partly consumed (700 of 900 = 78%), which fails an 80% per-slice bound even with the correct denominator, so a strict per-slice test is wrong for many-to-1 hops regardless.

**Verdict and reasoning.** The proposed fix is adopted, in a stricter form: conservation is always measured against the **inflow side**, per-slice only for 1-to-1 hops, at node-window level for many-to-1, 1-to-many and many-to-many hops (table in 19.4). Chain value-surviving is read as the slice amount at the end of a path divided by the slice amount at its origin, the same computation as the cycle return ratio, so the provenance model handles both. Tests are added: the smurf example and its mirror (one inflow scattered to ten receivers and reconsolidated).

**Changes.** New conservation-granularity paragraph and tests in 19.4; working rule in 17; edge-case rows 48 and 49.

### 28.4 Undirected Leiden and star networks (criticism 2C): mostly defended, conclusion accepted

**What was claimed.** Collapsing direction merges pure sources, pure sinks and round-trippers into one cluster, and hub down-weighting turns a 1-aggregator, 20-mule star (no internal triangles) into 20 disconnected singletons. Fix: keep Leiden as a macro-region partitioner and let the fan-in and scatter-gather detectors own stars.

**What we found.** The spec already said communities are "investigation regions, not a standalone laundering detector" (20.3), and 19.3 already keeps directional logic in the event view. The singleton claim is overstated: hub edges are **down-weighted, not removed**, so the star stays connected, and since each leaf has no other edges it normally stays in the same community. Down-weighting only fragments a star if edges are pruned below a threshold or the resolution is very high, which is a configuration risk, not a property of the method.

**Verdict and reasoning.** The conclusion is right and the spec was still exposed in one place: the community validation metric ("fraction of each planted typology inside one flagged community") would quietly score stars as community failures. That would make Leiden look bad for a job it was never given, and tempt someone to tune it to catch stars. The spec now says explicitly that stars are owned by the mule and scatter-gather detectors, excludes them from the community-validation denominator (reported separately as "expected low"), and notes that community velocity and density use attributed directed flows from the event view, so direction is lost in the partition but not in the statistic.

**Changes.** 20.3 scope bullet; 23 community-validation wording; 7.6; edge-case row 50; limitation in 27.

### 28.5 Exposure naming (criticism 3): accepted

**What was claimed.** "Upstream" and "downstream" exposure, with the sender labelled victim-like, is semantically unsafe: upstream conventionally means source of funds, and a launderer seeding a cycle also sends money to a mule. Fix: `outflow_exposure` (sent funds to flagged nodes) and `inflow_exposure` (received funds from flagged nodes).

**What we found.** "Backwards" is arguable (the sender is upstream of the recipient, so "exposure from upstream" can be read as either "I am upstream" or "the risk came from upstream"), but that is exactly the problem: the wording is ambiguous, and the parenthetical "victim-like" encodes a role inference that the data cannot support. A sender to a flagged account may be a victim, a placement source, or a payer to an unwitting merchant; a receiver from a flagged account may be a cash-out beneficiary or an innocent merchant.

**Verdict and reasoning.** Accepted fully. The names describe only the direction of money, which is observable, and assert nothing about guilt or victimhood. This is consistent with limitation 13 ("show exposure, not guilt") and with the principle that every alert is explainable from evidence. The words upstream and downstream are no longer used in schema, API or UI.

**Changes.** 20.5 directional bullet, 20.7, 8; working rule in 17; edge-case rows 32 and 53.

### 28.6 Anti-circularity leakage (criticism 4): 4a accepted, 4b partly accepted

**4a, structural tautology.** *Claim:* separate YAML files do not remove the fact that one author wrote both knowing the exact functional form, so near-1.0 in-spec scores show the DFS has no bugs, not that it generalises; feature the out-of-spec numbers. *Finding:* the spec already had wider generator ranges, out-of-spec variants, held-out configs and degradation curves (19.1), so the review is partly pushing on an open door. What was missing was a statement of **which numbers are the headline**, and a cure for the shared-author problem that configs alone cannot give. *Verdict:* accepted. In-spec results are kept, but only as a smoke test and regression guard (still useful, since a drop from about 1.0 means a bug); the out-of-spec and held-out degradation curves are the headline result in the demo and in section 11. A **blind injector** is added: a second team member writes one typology injector from a plain-language paragraph without reading the detector config or code, so at least one planted pattern has a different functional form. This costs about an hour and is the cheapest way to break shared authorship.

**4b, candidate recall masking.** *Claim:* structural searches run ungated at demo scale, so measuring what the behavioural route drops is academic unless gating is enforced on the large set and the precision/runtime trade-off reported. *Finding:* the spec did already say that filters gate chain expansion on the large dataset (20.2), but did not require the effect to be measured, and "purely academic" is too strong because the per-route nomination table at demo scale still shows which route contributed each planted account. *Verdict:* partly accepted. The right experiment is **gated vs ungated on the demo set** (ungated is the recall ceiling, gated is the production configuration), plus gated-only on the large offline set, each reported with recall, precision, candidate counts and runtime. Without it the large-set runtime claim has no recall number attached.

**Changes.** 19.1 (headline rule, blind injector), 20.2 (experiment), 23, 11, 15 (demo story), 14; edge-case rows 54 and 55.

### 28.7 Alert explosion (criticism 5): defended, with two refinements accepted

**What was claimed.** The spec lacks a subgraph deduplication step, so one 15-node ring would produce about twenty alerts (six cycles, twelve chains, a fan-in cluster, a community). Fix: add a case aggregation step between steps 5 and 6 of 20.1, merging pattern instances whose Jaccard overlap exceeds 0.4 into connected components.

**What we found.** The premise is factually wrong. Section 20.6 is a full consolidation design, it is step 7 of the detection flow in 20.1, section 9 states that overlapping findings are consolidated with expandable child findings, section 23 defines alert-level metrics (alerts per planted network, duplicate alerts, average unrelated accounts per alert), and register rows 38 and 39 cover it.

**Why the proposed Jaccard rule is not adopted as written.**
- Jaccard is **size-asymmetric**: a 3-account cycle contained inside a 30-account mule cluster has Jaccard 0.1 and would not merge, even though it is the same case. The existing rule (share a transaction, or share at least two non-hub accounts) merges it.
- In the review's own example the community is one of the items to merge. In the spec communities are context, never merge triggers, precisely because a large community overlapping many findings would chain unrelated alerts into one giant component.
- A pure overlap threshold has no hub protection: a single busy merchant shared by two unrelated networks would link them. The spec's rule excludes hub and commercial accounts from linking.
- The position of the step (after exposure, as step 7) is not functionally important, since alert priority uses member risk and exposure, which is why it sits after them.

**Refinements accepted.** The review exposed one real weakness in the spec's rule: "at least two shared non-hub accounts" is an absolute count, which can over-merge two large findings that happen to share two accounts. The account-based link now also requires an **overlap coefficient** |A∩B| / min(|A|,|B|) of at least 0.5 (configurable): the 3-in-30 case scores 1.0 and merges; two 30-account findings sharing two accounts score 0.07 and do not. And the review's example becomes an **acceptance test**: a planted 15-account ring yielding six cycles, twelve chains, a fan-in cluster and a flagged community must produce one alert with those as child findings (alerts per planted network = 1).

**Changes.** 20.6 steps 2 and 7; edge-case row 56. Jaccard remains in section 23 as one alert-vs-planted-network metric, which is a different use from the link rule.

### 28.8 Engine handoff friction (criticism 6): accepted

**What was claimed.** DuckDB, Polars, Numba, igraph and scipy.sparse use different ID conventions (strings/int64 vs contiguous integers), so silent indexing bugs are likely. Fix: one node index table (account_id to dense uint32) right after ingestion, used by every engine, mapped back only in the API layer.

**Verdict and reasoning.** Accepted fully; it is cheap and removes a whole class of silent bugs. Details added beyond the review: the index is assigned by **sorting account_id**, so it is identical for any row order and the row-shuffle determinism test in 19.4 stays valid; **induced subgraphs in igraph are renumbered**, so pruned graphs carry a vertex attribute with the global `account_idx` and results are mapped back through it; isolated accounts keep their index so matrix shapes never change. Tests: id/idx round trip, vertex count equals account count, subgraph mapping, identical mapping under shuffled input.

**Changes.** 19.2 (dense node index), 18.2 (index rule), 17 (working rule), 18.5 build order, 22; edge-case row 57.

### 28.9 What was deliberately not changed

- **All six detectors and FIFO attribution stay in the live path.** The review asked to cut the large set and extra attribution variants, not these; they are the core claim.
- **The three-view graph model and the two-stage architecture stay.** They are what makes the sliders work and what keeps order and amounts out of the undirected view.
- **The tech stack stays.** The engine-handoff criticism is solved by an index convention, not by removing engines.
- **Consolidation stays at step 7** with its transaction/account link rule rather than a Jaccard threshold (28.7).
- **In-spec evaluation numbers stay**, demoted to smoke tests rather than removed.

### 28.10 Residual risks after the review

- Scope is still large for a hackathon; the cut order in 18.6 is the mitigation and should be agreed before building starts.
- Community scores are descriptive, so any claim about communities must be phrased as "region worth reviewing", never "statistically significant".
- The blind injector is only as independent as the person who writes it; report its result separately and do not average it into the headline.
- At large scale there is no ungated ceiling, so large-set recall is a lower-confidence number than demo-set recall and is labelled so.

## 29. Second review round and response (review log)

A second external review raised three correctness issues in flow attribution (1A to 1C) and five further points (2 to 6). Same verdict rule as section 28: **accepted** if it exposes a real defect, ambiguity or cheaply removable risk; **defended** if the spec already handles it or the fix is worse. All eight items were accepted; item 4 is accepted with one nuance (29.6). The reviewer's framing is adopted: items 1A to 1C matter more than adding another detector, so no detector was added. Every change is written into the sections named below, the register (25), the decision log (26) and the limitations (27).

| # | Criticism | Verdict | Main change | Where |
|---|---|---|---|---|
| 1A | Same-timestamp transactions create fictional money paths | Accepted | Tie groups are unordered; no same-instant chaining by default; hypothetical sensitivity run | 19.4, 19.2 |
| 1B | Reversals create phantom balances | Accepted | Reverse outstanding lots only; compensating adjustment for forwarded funds; reversal-adjusted flag | 19.4 |
| 1C | Provenance memory not actually bounded | Accepted | Hard slice and fragment limits; deterministic, reported compaction; totals always preserved | 19.4 |
| 2 | Graph model contradicts directional exposure | Accepted | Directed event, directed collapsed, undirected for Leiden only | 5, 19.3 |
| 3 | Retention metrics lack cohort definitions | Accepted | Inflow-cohort retention vs account balance retention; hold time from arrival at current account | 19.4, 6, 19.5 |
| 4 | Connected components still chain unrelated alerts | Accepted, with a nuance | Temporal and flow-continuity compatibility check; related-alert cross references; unrelated-network test | 20.6 |
| 5 | No precise network-match definition | Accepted | Pre-registered tiered matching protocol | 23 |
| 6 | Five smaller corrections | Accepted | See 29.8 | 8, 16, 18.6, 20.3, 20.5 |

### 29.1 Same-timestamp transactions (1A): accepted

**Edge case solved.** A sends 10,000 to B at 10:00 and B sends 10,000 to C at 10:00. Sorting by `(timestamp, transaction_id)` is reproducible but not causal: one id order attributes the money through B, the other leaves it unattributed, and neither is justified by the data. A related case: timestamps recorded only to the minute make many unrelated events look simultaneous.

**What we did.** Events with the same timestamp, compared at the source's declared timestamp resolution, form a **tie group**. Within a tie group, outflows consume only lots that existed **before** the group's timestamp; inflows of the group create new lots only afterwards, so an inflow at t cannot fund an outflow at t. If the source supplies a `sequence_no` and declares it trustworthy, events sort by `(timestamp, sequence_no)` and chaining inside the timestamp is allowed in that order. Chaining inside a tie group without a trusted sequence is available only as a **hypothetical sensitivity run**, off by default, and every result from it is labelled hypothetical. Several outflows of one account inside a tie group consume the same pre-timestamp queue, so the set of lots consumed and the total taken from each lot do not depend on id order; only which outflow receives which slice does, and findings that rely on that are flagged `tie_sensitive`. New tests cover the A to B to C example, a shuffled-id run and coarse timestamp resolution.

**Why.** The alternative is a path that exists only because of an arbitrary id order. Not creating a path is the conservative failure: it may miss a genuine same-instant forward, and the hypothetical run quantifies that miss instead of hiding it.

### 29.2 Reversals (1B): accepted

**Edge case solved.** A sends 10,000 to B, B forwards 9,000 to C, then A's transfer is reversed. Restoring the full 10,000 to A's queue creates money that has already moved to C.

**What we did.** A reversal is split by where the funds are. The part still sitting in B's lots from the original transfer is removed from B and returned to A with its original provenance (here 1,000). The part already forwarded (here 9,000) is **not** restored: downstream history is preserved, a **compensating adjustment** is recorded against the original edge, and the downstream slices that came from the reversed transfer are marked `reversal_adjusted`, which makes any finding built on them `reversal_uncertain`. Total amounts are reconciled as lots plus recorded adjustments, so nothing is created or lost. The treatment follows a per-source `reversal_semantics` setting (default `recall`); a reversal is not assumed to equal putting money back into an untouched queue. Partial refunds follow the same split for the refunded amount, and an unlinked reversal is still an ordinary transfer (19.2). Test: the 10,000 / 9,000 example must restore 1,000, record 9,000 as an adjustment and flag C's lot.

**Why.** A phantom balance would inflate the sender's apparent holdings and corrupt every downstream hold-time, retention and conservation figure. Flagging the uncertainty is honest because the correct treatment depends on the institution's rules, which a synthetic dataset cannot supply.

### 29.3 Provenance memory (1C): accepted

**Edge case solved.** Parent pointers avoid copying paths but not **fragmentation**: repeated splitting and recombining can multiply slices without bound even with a depth limit, so the memory claim in 19.4 was not actually enforced.

**What we did.** Explicit limits: at most 64 slices per transfer and 512 fragments per account queue (configurable). When a limit is exceeded, compaction runs in a fixed deterministic order. Level 1 is **lossless**: merge slices that are pieces of the same parent lot. Level 2 is **lossy**: merge the smallest slices (sorted by amount, then origin account, then transaction id) into a `compacted` slice that keeps the summed amount, the origin account if they share one (otherwise `mixed`), earliest and latest hop timestamps and a count, but drops the path pointer. Level 3 collapses what remains into one `residual` slice per queue. Integer totals are preserved at every level and no fragment is ever silently discarded. Each run reports slices compacted, amount compacted, share of flow compacted and peak fragments per queue. Each finding reports a `compacted_share` of its path evidence; a compacted slice counts toward conservation totals but never as path evidence for a specific origin, and a finding above 10% compacted share is marked `path_uncertain`. Depth truncation is reported the same way. Tests: a split-and-recombine stress run, conservation after compaction, deterministic output under shuffled rows.

**Why.** The system may lose path detail but must not lose money. Reporting the loss lets a reviewer see when a path is a reconstruction and when it is a guess, and keeps the memory bound a property of the algorithm rather than a hope.

### 29.4 Graph model contradicts exposure model (2): accepted

**Edge case solved.** 19.3 used an undirected weighted graph "as a basis for exposure analysis" while 20.5 requires `outflow_exposure` and `inflow_exposure`; an undirected graph cannot tell them apart, so an implementer could produce direction-free exposure.

**What we did.** Section 5 and 19.3 now define: **directed event graph** (ordering, attribution, tracing, directional exposure), **directed collapsed graph** (structure and aggregate directional activity per ordered pair) and **undirected weighted graph** (Leiden only). Exposure, propagation, attribution and every detector read only directed views; the undirected graph is derived from the collapsed one and never feeds exposure.

**Why.** The direction of money is the observable fact the exposure names rest on; a view that discards it cannot support them.

### 29.5 Retention cohorts and hold time (3): accepted

**Edge case solved.** An account receives 10,000 in the window but already holds 90,000 from before; remaining balance 100,000 divided by window inflow gives a retention of 10. The arithmetic is fine and the interpretation is wrong. Separately, measuring hold time from the original transaction's timestamp would fold upstream transit time into the current account's hold time.

**What we did.** Two metrics. **Account balance retention** = closing balance / (opening balance + window inflow), always at most 1, context only. **Inflow-cohort retention** = the share of the value of lots created in the window that is still unspent at the end of a defined horizon; cohort pass-through is the share consumed within the rapid window. FIFO naturally separates a cohort from older lots because older lots are consumed first. Detector retention bounds, the conservation table and pass-through features use cohort definitions. Hold time uses each lot's **arrival time at the current account**, never the original transaction time or an upstream hop time.

**Why.** Retention that can exceed 1 cannot be bounded by a detector threshold, and mixing upstream transit into hold time would make long chains look slow at every hop.

### 29.6 Transitive merging of alerts (4): accepted, with a nuance

**Edge case solved.** A overlaps B, B overlaps C, A and C share nothing; connected components merge all three. Two unrelated networks that both pay a legitimate intermediary can also be chained through it.

**What we did.** An account-overlap link now also needs a **compatibility check**: (a) **temporal**: the findings' active intervals overlap or are within a gap G (default the larger of the two detector windows); (b) **flow continuity**: they share a transaction, or a shared non-hub account through which attributed value flows from a transaction of one finding to a transaction of the other. Account overlap alone never links findings. Links are processed in a fixed order and a merge is rejected if the merged alert's time span exceeds a configured cap. Findings blocked from merging stay separate alerts and carry a `related_alerts` cross reference, so an investigator can still see the connection. Tests: the 15-account ring stays one alert; **two unrelated networks sharing a legitimate intermediary stay two alerts**; a three-finding chain where the ends are far apart in time does not collapse.

**Nuance.** We did not forbid all transitivity. A genuine layering chain is a sequence of overlapping findings whose ends may share nothing, and that is one network. So transitivity stays, but only along links that pass the compatibility check.

**Why.** Overlap says accounts coincide; it does not say money flowed between the findings. Requiring flow continuity and time compatibility removes the legitimate-intermediary failure while keeping real chains together, and it is deterministic.

### 29.7 Network match protocol (5): accepted

**Edge case solved.** A planted 20-account network of which the detector finds 12, including the collector and most of the path; an alert holding the collector plus 40 unrelated merchants; two alerts for one network; one alert covering two planted networks. Without fixed rules these outcomes can be scored whichever way flatters the result.

**What we did.** Section 23 now defines, before any results exist, per alert and planted network: account recall, alert purity, anchor recovery (collector or typology-specific anchors) and path recovery (planted path transactions found). Success is tiered, not binary: L0 touched, L1 anchor found, **L2 network match** (recall at least 0.6, purity at least 0.5, all anchors, path recovery at least 0.5) and L3 strong match (0.9, 0.8, 0.8). The 12 of 20 case passes L2; the collector plus 40 merchants fails L2 on purity and is reported as L1 diluted. Each planted network gets at most one primary alert (best path recovery, then purity, then id); extra alerts touching the same network are duplicates; an alert matching several planted networks is primary for at most one and counted as an over-merge for the rest. Collector identification is also reported independently. Thresholds live in a versioned `eval_protocol` file committed before the first evaluation run; changing them afterwards creates a new version and both are reported.

**Why.** Fixing the definitions in advance is what makes alerts-per-network and consolidation numbers comparable and stops thresholds drifting toward the result.

### 29.8 Smaller corrections: accepted

| Location | Change | Reason |
|---|---|---|
| Section 8 | "guilty account" became "flagged account" | The system produces evidence, not verdicts |
| 20.3 weighted expectation | Self-loops dropped, parallel edges aggregated, zero-strength nodes excluded, ratio rather than capped density, still descriptive | Two implementations must give the same number |
| Section 16 | Demo currency INR, illustrative reporting threshold of 10,00,000, both configurable | Structuring detection needs a fixed assumption; the threshold is a synthetic demo value to be checked against current rules before any real use |
| 18.6 and 28.1 | "Takes seconds" became a benchmark target that includes fragmentation overhead | The claim was ours from the first round and had not been measured |
| 20.5 | Exact exposure formula (time-decayed, value-weighted share, depth-1 default) | Denominator and aggregation were undefined |

### 29.9 What was deliberately not changed

- No new detector was added; the review asked for correctness first.
- FIFO stays the live attribution and LIFO stays offline; the tie-group rule and limits apply to both.
- The overlap-coefficient link rule and its 15-account ring test stay; the compatibility check is added on top.
- In-spec results stay a smoke test; the matching protocol applies to the headline out-of-spec results.

### 29.10 Residual risks after the second review

- Compaction can still hide path detail in dense hub neighbourhoods; the reported compacted share is the mitigation, and the 10% threshold needs checking on the demo data.
- The default thresholds (64 slices, 512 fragments, match tiers, gap G) are starting points and must be fixed in the protocol file before results are viewed.
- Reversal handling is only as good as the assumed source semantics; the demo data should include at least one forwarded-then-reversed case.
- Dropping same-instant chaining can miss a genuine instantaneous forward; the hypothetical run measures how much.

## 30. Third review round and response (review log)

A third review raised four precision gaps. Same verdict rule as section 28. Each criticism was checked against the spec as it stood: parts the spec already covered are stated as defences, and every real gap is fixed in the sections named below, the register (25), the decision log (26) and the limitations (27). No detector was added.

| # | Criticism | Verdict | Fix | Where |
|---|---|---|---|---|
| 1 | Tie-group allocation lacks an explicit procedure | Accepted; invariants already present | Aggregate demand, consume once, deterministic cut order, mirror-order `tie_sensitive` check | 19.4 |
| 2 | Reversal accounting lacks a ledger example | Accepted; numbers already present, accounting was not | Memo-not-balance rule, per-reversal identity, net settled flow, worked ledger | 19.4, 20.5 |
| 3 | Component-level compatibility is unspecified | Partly accepted | Component-level acceptance test; pairwise check on the linking pair only | 20.6 |
| 4 | Exposure recurrence is ambiguous | Mostly accepted | Explicit recurrence, four tested properties, numeric tests | 20.5 |

### 30.1 Tie-group allocation (1)

- **Defended:** the set of lots consumed and the per-lot totals were already independent of id order, and `tie_sensitive` already existed (29.1).
- **Gap:** "consume the same queue" did not say whether outflows consume once or each from the head, which convention assigns slices, or when the flag fires.
- **Fix:** the five-step procedure in 19.4, with a worked example.
- **Why needed:** two implementations could conserve the same totals and still report different transaction-level paths.
- **Why this approach:** the order key uses `account_idx`, so it is stable under row shuffles. A contiguous cut adds few slices, where pro-rata would multiply them against the 64 and 512 limits. The mirror-order check flags a group only when allocation genuinely changes the result.

### 30.2 Reversal ledger (2)

- **Defended:** the 10,000 / 9,000 example, the 1,000 restored, the 9,000 adjustment and the `reversal_adjusted` flag were already specified (29.2).
- **Gap:** "lots plus recorded adjustments" could be read as adding the adjustment to balances or subtracting it from flow, and neither effective balances nor flow totals were defined.
- **Fix:** per-reversal identity (r = restored + adjusted), adjustments as memo entries, net settled flow = gross − restored, recalled funds removed from the recipient's cohort, and a worked ledger for A, B and C.
- **Why needed:** subtracting both the restored and the adjusted amount from A to B shows A whole again while C still holds 9,000, which is double counting.
- **Why this approach:** the observed ledger is never edited, so it stays auditable. Lots are conserved by construction, and effective balances never go negative.

### 30.3 Component-level acceptance (3)

- **Defended:** the check was not purely pairwise, since a span cap already applied to each merged component, and the hub and 15-account-ring tests already existed (20.6).
- **Gap:** a pairwise check plus a span cap still lets one weak bridge join two otherwise unrelated networks, and the spec did not say which test applies at component level.
- **Fix:** at each merge of two components, the pairwise check applies to the linking pair, plus a span cap and a bridge-materiality test (β of the smaller side's value), strongest links first, one decision per pair.
- **Why needed:** the unrelated-network test covered only intermediaries already marked as hub or commercial; an unlabelled intermediary was not covered.
- **Why this approach:** an all-pairs rule was rejected because it splits genuine layering chains (29.6). Bridge value measures money that actually crossed between the components, which is what consolidation claims. Processing strong links first means both sides are fully formed when a weak bridge is judged.

### 30.4 Exposure recurrence (4)

- **Defended:** same-direction propagation, the previous-snapshot rule and the [0, λ] bound were already stated, and repeated propagation was already impossible because depth is capped at 2 with no convergence loop.
- **Gap:** the recurrence was prose only. The role of flagged counterparties at depth 2, independence per direction and depth, the bound proof and the relationship-level (not time-respecting) nature were implicit.
- **Fix:** an explicit recurrence, four rules, four tested properties (bound, monotonicity, no echo, indirect bound λ²) and numeric tests, including a cycle.
- **Finding:** because exposure is monotone in depth, the maximum over depths always equals the last depth. It stays in the definition for clarity.
- **Why this approach:** a fixed iteration count with flagged accounts at base risk makes boundedness hold by construction rather than by convergence, and the numeric tests let two implementations be compared exactly.

### 30.5 What was deliberately not changed

- No all-pairs compatibility rule, and no pro-rata tie allocation.
- Exposure was not made time-respecting; the limit is documented in 27.
- Detectors, FIFO as the live attribution and the match protocol are unchanged.

### 30.6 Residual risks after the third review

- The tie-group order key is a convention; the mirror check reveals sensitivity but does not remove it.
- β, the span cap and the other new defaults are starting points to fix in the protocol file before results are viewed.
- Reversal handling still depends on the assumed per-source semantics (`recall`).
- Depth-2 exposure can overstate when the second transfer predates the first.

## 31. Fourth review round and response (review log)

A fourth review, written after the third round, argued that the spec is larger than a hackathon team can implement, raised three implementation-level bugs, and noted that the demo script never shows the attribution machinery and that the build order leaves the dashboard late. Same verdict rule as section 28. Each point was checked against the spec as it stood. **Factual note:** the review quoted about 6,500 words, 73 edge cases and 34 decision-log entries. Before this round the file held about 24,000 words, 73 register entries and about 52 decision-log entries. The conclusion holds and is stronger at the real size.

**Freeze rule.** After this section the spec is frozen as v1.0. Later changes come only from defects found while implementing, recorded as dated amendments in the affected section and the register, not as new review rounds.

| # | Criticism | Verdict | Fix | Where |
|---|---|---|---|---|
| 1 | Spec-to-code ratio inverted; custom algorithms will consume the build | Accepted in substance; designs stay | Two-pass implementation tiers, extended cut order, freeze rule | 18.7, 18.6, 14 |
| 2A | Reversal lookup cannot separate lots from different transfers | Accepted; scenario assumed a buggy index, but the field was missing | `direct_tx_id` on every lot; lookup by it; compaction never merges lots | 19.4 |
| 2B | Compaction zeroes bridge value and splits high-fragmentation networks | Accepted; chose flagging over pro-rata | Compacted slices never merge; `merge_uncertain_compaction` through `compacted_bridge_amount`; new test | 20.6, 19.4 |
| 2C | Depth-2 exposure asymmetry on bidirectional pairs | Defended (depth already capped at 2); validation added | Config validation accepts only D = 1 or 2 | 20.5 |
| 3 | Demo never shows the attribution work | Accepted | Confidence badge, demo step 5, naive-join comparison | 10, 15, 23 |
| 4 | Dashboard last risks late payload mismatch | Partly accepted; order kept, contract-first added | Frozen API models and fixtures, early benchmark | 18.5 |

### 31.1 Scope versus build time (1)

- **Defended:** 18.6 already separated the live demo from offline artefacts and gave a cut order (28.1).
- **Gap:** the cut order did not cover the mechanisms added in rounds 2 and 3 (mirror-order check, Level 2 compaction, partial-reversal marking, bridge materiality with pair memory), and section 14 listed them all as must-have. A team following the spec had no safe way to simplify them.
- **Fix:** 18.7 splits each mechanism into a pass-1 and a pass-2 level, the cut order puts the pass-2 items right after pro-rata attribution, section 14 moves them to should-have, and the runs table records which refinements were enabled.
- **Why needed:** each is custom stateful code where an off-by-one in a slice cut or a pointer mutation can cost hours, and the core claim (FIFO provenance, six detectors, per-typology evaluation) must not be starved by them.
- **Why this approach:** every design is kept and only the implementation order changes. Pass 1 still conserves money and reports its losses (for example, more `compacted_share` without Level 2), so results stay honest. Deleting the refinements was rejected because they carry the invariants and the differentiator. A bare freeze without tiers was rejected because it does not reduce the work.

### 31.2 Lot identity (2A)

- **Defended:** slices already carry an origin transaction, and each transfer creates one lot at its receiver, so the reversal rule has a well-defined target.
- **Gap:** the lot definition had no field for the transaction that created the lot. An implementation indexing lots by origin account could not separate two transfers from the same origin, and nothing said compaction must keep lot identity.
- **Fix:** `direct_tx_id` on every lot, reversal lookup by it, partly consumed lots contribute their remaining amount, and compaction merges slices inside lots only.
- **Test:** A sends T1 and T2 to B; B partly consumes T1's lot; reversing T1 restores only T1's remaining amount and leaves T2's lot untouched; the same holds after forced compaction of slices inside T1's lot.
- **Why needed:** without it the reversal ledger of 30.2 cannot be implemented deterministically.
- **Why this approach:** one field, no new mechanism. Keeping lots whole under compaction also preserves arrival times, which the spec already promised for hold time.

### 31.3 Compaction versus bridge value (2B)

- **Defended in part:** shared transactions still count toward bridge value, compacted slices keep their amount, a single origin account if there is one, and hop timestamps, and `path_uncertain` already marks findings above 10% compacted share. Bridge value falls by the compacted share, not to zero.
- **Gap:** the interaction was unstated, and a network concentrated on a heavily fragmented hub can lose enough bridge value to fail β and split without any marker.
- **Fix:** compacted slices never count toward bridge value. `compacted_bridge_amount(P, Q)` is computed for rejected merges, and where it would have tipped the test the pair stays split and carries `merge_uncertain_compaction`. A compaction-bridge test is added to the acceptance tests.
- **Why not pro-rata:** a temporal pro-rata estimate invents path evidence, contradicts the rule that compacted slices are never path evidence, and makes alert boundaries depend on a guess.
- **Why a flag:** the split stays visible to the investigator, and the per-run count tells the team whether to raise the fragment limit. Whether this triggers on the demo data is an empirical question to check with the benchmark.

### 31.4 Depth validation (2C)

- **Defended:** depth was already at most 2 (20.5, 30.4), which excludes the review's D = 3 extension. The review's worked chain is correct but is the case the cap prevents.
- **Gap:** the cap was prose. A config value or dashboard control could still pass 3.
- **Fix:** config validation accepts only D = 1 or D = 2, with a test that D = 3 is rejected.
- **Why this approach:** the bound proof (λ and λ²) and the numeric tests assume a fixed small depth, so the cheapest safe change is to make that assumption a validated setting.

### 31.5 Demo visibility (3)

- **Gap:** section 15 showed none of the attribution machinery, so a reviewer asking why this beats a SQL join had no visible answer.
- **Fix:** a badge on every multi-hop trace (`attribution-stable`, or the applicable flags with the compacted share and, when the sensitivity table exists, the LIFO range), a new demo step that follows one chain across four hops and contrasts it with the naive join, and an attribution comparison in 23 measuring path recovery and false-path rate for the naive join against FIFO.
- **Why needed:** attribution with provenance is the strongest differentiator and was the least visible.
- **Why this approach:** it reuses data the system already holds (reason-code flags, ground-truth path transactions) and adds no detector. Reporting the comparison separately keeps the four-arm ablation clean.

### 31.6 Build order (4)

- **Defended:** 18.5 already put three essential views first and Docker last, and the evaluation script was already planned.
- **Gap:** the dashboard was step 5 with no early API contract, so payload mismatches would surface late, and the performance targets in 18.6 had no early check.
- **Fix:** the new order in 18.5 freezes pydantic response models and serves fixture JSON right after attribution, runs the FIFO benchmark in step 2, settles the frontend choice before the contract is frozen, and runs the evaluation script after each detector lands.
- **Added by us:** the generator's lifecycle rows start with one case each (18.7), because edge-case generation is a known time sink.
- **Why not build the UI first:** the dashboard needs real results to be meaningful. Fixtures cover the gap, and the contract is what removes the late-integration risk.

### 31.7 What was deliberately not changed

- No detector added or removed, and every design from sections 29 and 30 is kept; only implementation order changed (18.7).
- No pro-rata estimate for compacted flow, and no all-pairs consolidation rule.
- The review's "stop editing now" is accepted as the freeze rule above, not as a reason to skip the changes in this section.

### 31.8 Residual risks after the fourth review

- Pass-1 compaction (Level 3 only) loses more path detail, so more findings may become `path_uncertain`. The benchmark and the per-run compaction report show how often.
- `compacted_bridge_amount` is an upper bound used only to flag a near-miss; it does not decide merges.
- The badge shows a LIFO range only if the offline sensitivity job has run.
- The pass-1 and pass-2 split is an effort estimate, untested until the first implementation pass.
- The benchmark in 18.5 step 2 may force a smaller demo set or lower fragment limits, and the plan should change if it does.

## 32. Amendment A1 (2026-12-17): external benchmark evaluation

This is a dated amendment under the freeze rule of section 31, not a fifth review round. It adds one scope item, an external benchmark evaluation, and fixes the evaluation rules around it. It was proposed in an outside critique and checked against the spec before adoption. Only the accepted parts are recorded here.

| # | Proposal | Verdict | Where |
|---|---|---|---|
| 1 | IBM AMLworld as the main evaluation, generator kept for the live demo | Accepted | 23, 19.1 |
| 2 | Pattern mapping written before results; random, bipartite and stack out of scope; structuring stays on the generator | Accepted with correction (fan-out and gather-scatter have no dedicated detector) | 23 |
| 3 | Tuning discipline: fixed split and parameters first, report on the later period | Accepted, with one policy chosen (default no tuning, declared exception only) | 23 |
| 4 | Leakage rules | Accepted, narrowed to supervised or tuned components; the main system is label-free and retrospective | 23, 27 |
| 5 | Report order: transaction and pattern level first | Accepted | 23 |
| 6 | Comparability: only transaction-level metrics on the published split | Accepted, with a defined projection and a split-confirmation step | 23 |
| 7 | Wording: "synthetic benchmark", never "real-world" | Accepted | 27 |
| 8 | IBM adapter in build step 1, protocol committed before the IBM run | Accepted | 18.5 |

### 32.1 The evaluation rules and why they are needed

- **Gap:** every earlier number came from a generator that the same team wrote, with the out-of-spec and blind-injector mitigations of 28.6. A reader can still argue the system graded itself. IBM's labelled simulator, built by an independent group, removes that objection cheaply.
- **Pattern mapping corrected:** the outside proposal mapped fan-out and gather-scatter to existing detectors, but section 20 has no dedicated detector for either. The protocol therefore names the nearest detector per pattern or declares the pattern out of scope, and reports out-of-scope recall in a separate row so the headline is honest and the gap stays visible.
- **Tuning policy:** the spec already fixes hand-set parameters before results are viewed, so the default is no tuning on IBM. An exception is allowed only if declared in the protocol beforehand, tuned on the early period with an embargo gap at least as long as the longest detector window, and reported on the later period only.
- **Leakage narrowed:** the pipeline uses no labels and detects retrospectively over the whole window, so using future context inside the window is legitimate. The rule that matters applies to any supervised or tuned component: strict time cutoffs and no neighbour risk from labels. The claim is retrospective detection, not early warning.
- **Why this approach:** each rule is a written commitment in the protocol file, so it costs a few hours of writing and no new algorithm. Rejected alternatives are listed in the decision log of section 26.

### 32.2 What changed elsewhere

- **18.5:** the IBM adapter and the `eval_protocol` file move into build step 1, so adapter problems surface early.
- **18.6 and 19.1:** the blind injector becomes a cut candidate, cut right after the pass-2 refinements of 18.7, because external labels now carry most of the independence argument. This is a judgment call; keep it if time allows.
- **23:** the new external benchmark block holds the eight rules above.
- **25, 26, 27:** register rows 80 to 83, five decision-log rows, new limitations, and the claim wording now names the IBM benchmark and states that detection is retrospective.

### 32.3 Deliberately not changed

- No supervised model (LightGBM or similar) is added to the evaluation. The label-free design of 4.11 and 18.1 stands.
- The other proposals in the outside critique (currency handling for the IBM adapter, the offline run at 5M rows, tie-group handling at minute resolution, and the extra investigator features) are not part of this amendment. Each needs its own decision when implementation reaches it.

### 32.4 Residual risks after this amendment

- The IBM adapter, its column mapping and the dataset's published split details were not verified against the data and must be confirmed from the dataset documentation before the protocol is committed.
- The nearest-detector mapping for fan-out and gather-scatter is a judgment made in the protocol file. A poor choice lowers apparent recall for those patterns, which is why the not-targeted row exists.
- The tuning exception, if used, depends on the embargo gap being long enough. A gap that is too short leaks pattern information across the split.
- A transaction-level projection from alerts is a design choice. A different projection changes precision and recall, so it must not change after results are viewed.
