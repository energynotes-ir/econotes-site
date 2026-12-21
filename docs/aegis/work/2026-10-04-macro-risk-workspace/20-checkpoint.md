# Macro Risk and Scenario Workspace — Checkpoint

## Current state

- Parent plan: `docs/aegis/plans/2026-10-04-macro-risk-scenario-workspace.md`.
- Branch/HEAD at checkpoint: `main` / `b5ed587268411dc70866982d22312d1e4f0b7667`.
- Descriptive risk, relationship, scenario, event, and static-export workspace slices remain complete.
- User approved the exact ML prediction contract (Gate A) and the narrow baseline/model scope (Gate B) on 2026-10-21. Both approvals are recorded in `ml_pipeline/PIPELINE.md` and `ml_pipeline/PREDICTION_CONTRACT.md`.
- Steps 4–14 are complete. Gate C was approved and executed on 2026-10-21; the frozen final test was scored exactly once. Gate D report is prepared. No model is eligible for publication and deployment has not been requested.

## Preparation work completed

- Snapshot used: `2026-10-20T15:31:59Z`; 60 series, 37,111 points, 648 bonds, and zero published events.
- Reproducible preparation workbench: `ml_pipeline/02_prep.py`; logic in `ml_pipeline/prep.py`; checks in `ml_pipeline/test_prep.py`.
- Main target is the five-session cumulative TEDPIX log return. The common complete-case panel contains 1,609 origins from 2020-01-04 through 2026-10-12.
- Purged chronological split: 966 development-train origins, 319 validation origins, 324 final-test origins. A date-only check finds 66 non-overlapping final-test origins, above the 40-origin minimum. The test fingerprint remains frozen locally at `ml_pipeline/.guard_state.json`; the counter was zero before Gate C and is now `test_touches=1` after the single authorized score.
- Five expanding development folds use a five-session purge. Train-only statistical screens include ADF/KPSS, return autocorrelation and ARCH-LM, constant-mean CUSUM, tail summaries, training correlation, and robust outlier flags. Flagged outliers were retained.
- StandardScaler preprocessing was fit per development fold and on outer development-train rows, then applied to matching validation rows. No imputation or final-test transform was used.
- The historical YTM estimate remains excluded pending source-methodology and release-time review. Since published timestamps lack general historical vintages, results must remain pseudo-out-of-sample.
- Derived panels and reports are under `ml_pipeline/artifacts/prep/`; the final-test rows are not written to these CSVs. Figures for steps 4–8 are under `ml_pipeline/figures/`.

## Gate B work completed

- Reproducible workbench: `ml_pipeline/03_model.py`; fitting and scoring logic: `ml_pipeline/modeling.py`; focused checks: `ml_pipeline/test_modeling.py`.
- Compared zero-return and expanding-training-mean baselines with Ridge (`alpha=1,10`) and shallow gradient boosting (depth 2,3; fixed 100 trees) across five expanding, purged development folds. All eight model/panel configurations and 50 fold score rows are saved under `ml_pipeline/artifacts/modeling/`.
- Zero return was the development reference baseline (mean non-overlap MAE 2.9289 pp). The best model per panel was worse on development folds: no-FX depth-2 boosting 3.3362 pp; with-FX Ridge `alpha=10` 3.3508 pp.
- Locked specifications were evaluated once on 319 validation origins, including 64 non-overlapping origins. Non-overlap MAE: zero baseline 2.4093 pp, no-FX model 2.3805 pp, with-FX model 2.5324 pp. The with-FX candidate was 0.1519 pp worse than the no-FX candidate on the same validation origins. No stable edge is established.
- Validation error analysis found forecasts compressed toward zero and only four high-volatility non-overlapping origins. No tuning followed. Vintage limits mean validation and final-test findings remain pseudo-out-of-sample estimates.

## Gate C work completed

- `ml_pipeline/04_eval.py` contains the validation-only Step 13 analysis and one-time Step 14 evaluation. The final-test guard count is `test_touches=1` for the frozen 324-origin split; do not rerun the test or tune from its result.
- The test includes 66 non-overlapping origins from 2025-06-02 through 2026-10-12. Primary MAE (percentage points): zero return 3.5463, no-FX model 3.4553, with-FX model 3.3804.
- Paired 95% moving-block bootstrap improvements vs zero return: no-FX 0.0910 pp (−0.2530, 0.4573); with-FX 0.1659 pp (−0.2327, 0.6016). Incremental with-FX improvement vs no-FX: 0.0749 pp (−0.1379, 0.2996). All intervals include zero; development performance also failed to beat zero return. No stable edge is established, and there is no eligible site forecast artifact.
- Aggregate report, metrics, and bootstrap output are under `ml_pipeline/artifacts/modeling/step14_*`; Figure 14 is under `ml_pipeline/figures/`. A report-only re-export path was verified without another test access.

## Verification

- `./ml_pipeline/.venv/bin/marimo check ml_pipeline/02_prep.py` passed.
- `./ml_pipeline/.venv/bin/python -m unittest ml_pipeline.test_prep -v` passed (5 checks).
- `./ml_pipeline/.venv/bin/marimo export html ml_pipeline/02_prep.py -o ml_pipeline/.prep-preview.html --no-include-code` completed successfully; preview and generated cache were removed after review.
- `./ml_pipeline/.venv/bin/python -m unittest ml_pipeline.test_modeling -v` passed (4 checks); `marimo check` and HTML export of `03_model.py` passed.
- Gate C checks: `marimo check ml_pipeline/04_eval.py` and one HTML export passed; the export reused the saved aggregate report. The preparation/modeling/error-analysis/final-evaluation suites passed (13 tests), and `git diff --check` passed. The only emitted diagnostic was statsmodels' upstream `acorr_lm` FutureWarning.
- The final-test split was not loaded or scored during Gate B. After the single Gate C evaluation, no forecast was exported to the site; no deployment, commit or push occurred.

## Next steps

- Present the Gate D report. Do not advertise current candidates as validated forecasts: development-fold MAE was worse than zero return for both feature panels, final-test intervals include zero, and the strict stable-edge rule failed.
- Preserve the one-touch final-test lock. Any new target, feature set, model search, retest, publication, or deployment needs a separately defined and approved protocol.

## Product-direction continuation — 2026-12-05

- Current continuation slice: make the relationship workspace's timing limits and the scenario/forecast distinction visible, then refresh the local static snapshot from the current SQLite data. This extends Task 6's separation requirement; it does not change the ML contract or reopen Gate C.
- Worktree at this checkpoint: branch `main`, HEAD `faa03da51c4e43fb8c9e907b00c4fde80755d432`; pre-existing unrelated work remains in the dirty tree. No commit, push, or deployment was made.
- Correction to the earlier continuation note: `api/econotes.db` is present (about 71 MB). To preserve it, the export ran against a SQLite backup in a temporary directory; the original database was not migrated or modified. The exporter rebuilds its output directory, so only the four validated changed JSON files were copied into `public/data`.
- Refreshed local static snapshot: 56 series / 37,015 observations, generated 2026-12-05. This timestamp is build time, not source freshness. Liquidity, base money, and CPI index levels end 2026-03-20; monthly CPI rates end 2026-11-21; most daily market series end 2026-12-01 and yield ends 2026-12-02. Source publication dates exist for 16 observations and retrieval timestamps for 8,385; no full historical vintage archive is available.
- User-facing slice: relationship view reports source-publication-date coverage for both selected series and warns when calculations use observation dates. Scenario OLS is labeled a historical relationship; conditional multi-driver scenarios and model-based forecasts are marked unavailable. The point estimate no longer uses causal “effect” wording.
- Guided relationship dossier: default is USDT free-market rate before TEDPIX, framed as a question about co-movement rather than impact. The 12-month snapshot contains 241 aligned daily changes from 2025-12-02 to 2026-12-01; the interface states the question, effective sample count, date span, and lag unit.
- Subperiod stability: chronological pairs are split into two approximately equal halves. The UI reports each half's dates, sample count, and contemporaneous correlation; coefficients are suppressed below 30 observations per half. This is descriptive and is not a structural-break test or a test of coefficient differences.
- Snapshot preview for daily log changes in USDT and TEDPIX: first-half correlation −0.055 (n=120), second-half −0.158 (n=121). These weak negative sample correlations do not establish that FX has no effect; the comparison has no controls or inferential uncertainty estimate.
- Verification: 20 analytics tests (including the subperiod split and sparse-sample guard); 8 API/static-export tests from the snapshot slice; typecheck; targeted ESLint; `npm run build:static`; all 675 JSON files parsed in the snapshot slice; `git diff --check` passed. Local HTTP returned 200, but browser visual and narrow-viewport review did not complete.
- Evidence covered: numeric transformation/lag logic, API/export contracts, static compilation, snapshot JSON integrity, and desktop page response. Uncovered: rendered visual hierarchy/mobile behavior, full user task validation, point-in-time release alignment, and the still-unimplemented transmission-mechanism graph and statistical event detector.
- Drift decision: continue within product scope. Guided FX/TEDPIX analysis now includes a first descriptive subperiod comparison alongside rolling and volatility-regime correlations. Next evaluate suitable uncertainty/break-detection methods and specify/backtest a separate statistical event detector. Do not present 19 quarterly CPI/liquidity changes as a stable lag finding, do not add a model-based scenario without a defined/evaluated method, and do not rerun the frozen final test.

## Product-review continuation — 2026-12-05

- User supplied a product assessment emphasizing economic relationships, transmission mechanisms, statistical event detection, conditional scenarios, and benchmarks. The assessment is treated as proposed direction, not as proof that these capabilities exist in the public site.
- `docs/PRODUCT_DIRECTION_AND_GAP_ASSESSMENT.md` now records the added pre-migration checks: data trust, alert replay/false alarms, inference labels, analyst workflow, reproducibility, and constrained agent/API access. It also says not to choose a new backend until a real analysis workflow demonstrates a measured limitation of static delivery.
- Transmission mechanisms need an Iran-specific, multi-channel map. Treat OMO/repo, bond yields, base money/liquidity, FX market segments and CPI as distinct observed proxies; do not call bond yields the policy rate or imply that a theoretical edge is empirically identified. Financing costs, expectations and credit quality remain data gaps where no defensible series exists.
- Official benchmark pages were rechecked on 2026-12-05. FRED/ALFRED vintage endpoints and Trading Economics PIT support point-in-time data as a key benchmark; FocusEconomics product materials illustrate consensus range and panel dispersion. OpenEcon Data describes an agent/MCP access layer, but its coverage claims are self-reported, its repository is AGPL-3.0, and free-form code execution needs explicit sandbox controls. These are patterns to evaluate, not evidence that Econotes should copy code or claims.
- Candidate readiness was recomputed from the current static JSON and `alignedChanges`: liquidity/CPI has 19 quarterly changes; free FX/monthly CPI 66 (with source publication time on only 8/67 CPI points and none on FX); domestic/global gold 2,332 daily changes; free FX/TEDPIX 1,649 daily changes. These are descriptive pair counts. The current snapshot has no PPI series; current YTM has 9 points, while the long history is calculated and still requires methodology review. The product brief now documents this scorecard and corrects its stale note claiming the static snapshot had not been regenerated.
- No product code, database, static data, or site deployment changed in this review slice. Next product work should select an Iran-relevant dossier from the scorecard, improve its timing/data requirements, then define and backtest one narrowly scoped detector before implementation. Preserve Gate C's single-use final-test lock.

## Preservation

- Preserve `orginal_and_chart_data.ipynb` and `docs/AGENT_HANDOFF.md`; both were already modified/untracked at task start and were not edited.
- No commit, push, deployment, or remote change was made.

## Junior pilot continuation — 2026-12-16

- Parent requirement: user-directed `docs/NEW_DEV_PLAN.md`, Phase 1 junior ownership, Sprints 2–3; product navigation also follows the signed decisions in `docs/PHASE_0_SENIOR_DECISIONS.md`. This newer plan places research dossiers under Macro Analysis and currency, equities, gold, bonds, and the risk watch under Markets & Risk. The older workspace plan remains the boundary for calculation ownership, API/static compatibility, and forecast eligibility.
- Resume snapshot: `/Users/amin/Documents/Corporate/EcoNotes`, branch `main`, HEAD `faa03da51c4e43fb8c9e907b00c4fde80755d432`, `origin/main` at the same commit, no staged paths or active Git operation. Existing dirty/untracked work was present before this continuation and is preserved.
- Completed in the current worktree and freshly rechecked before this slice: two fixed research cases, direct links and ranges, aligned charts and tables, CSV/JSON reproducibility tests, static export build. The acceptance protocol is `docs/PHASE_1_USER_ACCEPTANCE.md`.
- Audit finding / active slice: Markets currently exposes only indices and bonds; currency, gold, and risk are absent there, while RiskDesk is exposed under Macro Analysis. Add stable market routes and visible tabs for all five approved areas, render currency/metals with existing series cards, move the RiskDesk entry to Markets & Risk, keep the old risk hash as a compatibility alias, and state the previous-observation basis on overview/watch cards. Do not change numerical owners, API/database/static-data contracts, ML artifacts, or deployment state.
- TDD route: strict under the recorded dashboard/navigation contract posture in `docs/aegis/plans/2026-10-04-macro-risk-scenario-workspace.md`. RED observed in `src/lib/app-route.test.mts`: currency/gold/risk routes collapse to indices and the old risk-tool URL still resolves to Analysis.
- Verification for this slice: 28 focused analytics, route, and dossier checks; typecheck; targeted ESLint; `git diff --check`; and a successful static export build in the isolated `.phase1-static-validation/` copy. Chrome confirmed all five market destinations, the legacy risk hash, the 390px layout without horizontal overflow, and matching title coordinates (0px for research index vs risk; 2px for an open dossier vs risk). The risk UI keeps volatility/drawdown in the default view, places semideviation/VaR/ES in the collapsed specialist section, and suppresses VaR/ES below five tail observations in the UI and CSV.
- User acceptance: the user asked to ignore the five-analyst test for now. It was not run and is not represented as passed; senior research/product sign-off is also unrecorded. The technical delivery proceeds without a user-acceptance claim.
- Drift decision: align the newer approved product map with current implementation while preserving the legacy risk URL; retain the existing RiskDesk and data owners. The research-list intro spacing is adjusted so its heading aligns with the risk page. No API, database, forecast, or release scope is opened.
