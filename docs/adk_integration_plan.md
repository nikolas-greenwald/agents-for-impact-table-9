# ADK Integration & Remediation Plan (`adk-integration`)

**Base Branch:** `adk` (`b7d317e` — *"agent init build"*)
**Target Branch:** `adk-integration`
**Reference Specs:** `docs/feature_spec_nic.md` · `docs/feature_spec_merged.md` · `agent/README.md`
**Goal:** Resolve all live-BigQuery schema crashes (P0) and ADK/MCP/spec violations (P1) on `adk`, verify end-to-end execution against live Mississippi (`MS`) BigQuery tables and `ReferralGraph`, and prepare clean integration hooks for the Custom Web UI.

---

## Phase 1 (P0): Fix Live BigQuery Column Crashes & Missing Imports

All three tool modules currently reference non-existent BigQuery columns or omit `BigQueryExecutionError` imports and will fail immediately on live queries.

### 1.1 `agent/first_milestones/tools/graph_audit.py`
* **Missing import:** Add `BigQueryExecutionError` to `from first_milestones.bq_client import bq_client, get_bq_graph_client, BigQueryExecutionError` (fixes `NameError` at lines 67, 173, 239).
* **`trace_breached_chains` summary SQL (lines 89–98):**
  - *Bug:* Queries `total_delay_days` directly on hop-level `deidentified_part_c_referral_logs`.
  - *Fix:* Aggregate per `case_chain_id` in a CTE first:
    ```sql
    WITH chains AS (
      SELECT
        case_chain_id,
        SUM(handoff_wait_days) AS total_delay_days,
        COUNT(*) AS hop_count
      FROM `{cfg.project_id}.{cfg.dataset_id}.deidentified_part_c_referral_logs`
      WHERE state_code = @state_code
      GROUP BY case_chain_id
    )
    SELECT
      COUNT(*) AS total_chains,
      COUNTIF(total_delay_days > 45) AS breached_chains,
      AVG(IF(total_delay_days > 45, total_delay_days, NULL)) AS avg_breached_days,
      COUNTIF(total_delay_days <= 45) AS compliant_chains,
      AVG(IF(total_delay_days <= 45, total_delay_days, NULL)) AS avg_compliant_days
    FROM chains
    ```
* **`diagnose_bounce_hubs` SQL (lines 139–169):**
  - *Bug:* Queries non-existent columns `rejection_reason`, `rejection_flag`, `from_provider_id`, `to_provider_id`.
  - *Fix:* Use actual schema columns (`source_provider_id`, `target_provider_id`, `handoff_reason`, `transmission_channel`, `handoff_wait_days`, `active_waitlist_count`). Compute bounce counts via `handoff_reason LIKE 'Re-Referral Bounce%'` and compute `effective_downstream_delay_days` from actual `case_chain_id` chains passing through `target_id` (instead of `avg_handoff * 3.5`). Pull actual distinct `handoff_reason` values instead of hardcoded list at lines 195–199.
* **`simulate_network_fix` SQL (lines 228–249):**
  - *Bug:* Queries non-existent `total_delay_days`, ignores `hub_ids`, and multiplies by hardcoded `0.846`.
  - *Fix:* Aggregate per `case_chain_id` in a CTE, identify chains where `source_provider_id IN UNNEST(@hub_ids)` or `target_provider_id IN UNNEST(@hub_ids)`, replace `paper_fax` hop wait days on those hubs with the empirical `ehr_electronic_portal` median/average hop wait from `deidentified_part_c_referral_logs`, and compute exact `cases_brought_under_45d` and `total_child_days_saved` directly from the query. Frame output text as an **empirical what-if estimate** (no autonomous policy mandate).

### 1.2 `agent/first_milestones/tools/equity_audit.py`
* **Missing import:** Add `BigQueryExecutionError` to `from first_milestones.bq_client import get_bq_graph_client, BigQueryExecutionError` (fixes `NameError` at lines 85, 119).
* **Schema & aggregation fix (lines 41–80):**
  - *Bug:* Queries non-existent `total_delay_days`, `breached_45_day_mandate`, `audit_poverty_under5_rate`, `audit_black_under5_share`, `audit_hispanic_under5_share`, `audit_white_under5_share`, `audit_nonwhite_share`.
  - *Fix:* Aggregate `deidentified_part_c_referral_logs` to 1 row per `case_chain_id` (`SUM(handoff_wait_days) AS total_delay_days`, `SUM(handoff_wait_days) > 45 AS breached_45_day_mandate`, `ANY_VALUE(child_home_tract_geoid)`), then join to `acs_under5_tract_demographics` using real columns: `poverty_rate`, `no_vehicle_rate`, `audit_black_share`, `audit_hispanic_share`, `audit_asian_share`, `audit_indigenous_share`, `audit_white_share` (compute `1.0 - audit_white_share AS audit_nonwhite_share`).
* **Remove hardcoded tracts & findings (lines 160–189):**
  - Replace hardcoded `28049002200` / `28151000300` and `"34.2% vs 16.8%"` strings with a live `ORDER BY breached_cases DESC LIMIT 5` tract query and dynamically formatted cohort averages.

---

## Phase 2 (P1): Fix ADK, MCP, Graph Routing & Server Spec Violations

### 2.1 Wire BigQuery Built-In Remote MCP + Architectural `audit_*` Firewall
* **Files:** `agent/first_milestones/agents/coordinator.py`, `agent/first_milestones/agents/equity_auditor.py`, `agent/first_milestones/mcp_tools.py`
* *Bug:* `get_bigquery_mcp_toolset()` in `mcp_tools.py` is never imported or attached. Furthermore, exposing raw BigQuery `execute_sql` directly to the routing coordinator would allow the LLM to query `audit_*` columns from `acs_under5_tract_demographics` during routing (reducing the `audit_*` firewall to a soft prompt rule).
* *Fix (Defense-in-Depth Firewall):*
  1. **Routing-Safe BigQuery View (`v_acs_routing_safe`):** Create a view excluding all `audit_*` columns and point `pathway_router.py` (and any root-level lookup) exclusively to it:
     ```sql
     CREATE OR REPLACE VIEW `a4i_early_intervention.v_acs_routing_safe` AS
     SELECT * EXCEPT (
       audit_black_share,
       audit_hispanic_share,
       audit_asian_share,
       audit_indigenous_share,
       audit_white_share
     )
     FROM `a4i_early_intervention.acs_under5_tract_demographics`;
     ```
     Only `equity_audit.py` (inside `EquityAndBriefAgent`) queries the base `acs_under5_tract_demographics` table.
  2. **Scope Remote MCP + ADK `before_tool_callback` Guardrail:**
     - Attach `get_bigquery_mcp_toolset()` to `EquityAndBriefAgent` (post-output only) **or**, if attached to `first_milestones_coordinator` for ad-hoc NSCH/OSEP lookups, add a deterministic ADK `before_tool_callback` that **hard-rejects any `execute_sql` call** referencing `audit_` or `SELECT *` against `acs_under5_tract_demographics` before it reaches BigQuery.
     - *(Production note for pitch deck: enforce at the IAM layer via BigQuery Column-Level Access Control / Policy Tags or an Authorized View with separate Routing vs. Equity-Audit service accounts.)*
* **System Prompt Grounding Fix (lines 60–62 & 95):**
  - Remove hardcoded fictional name `"Pine Belt Regional Intake Center"` and hardcoded `"4.1 days"` for `SYN-PROV-MS-012` (real MS data: `Jackson Regional Part C Intake & Service Coordination Desk #12 [Synthetic]`, `median_internal_wait_days = 6`). Instruct the agent to always report exact values returned by tools rather than memorized prompt constants.
  - Ensure prompt tone is strictly **human-in-the-loop decision support** (present ranked options & empirical estimates; never dictate policy or unilaterally block referrals).

### 2.2 Upgrade `pathway_router.py` (`C3`, `B3`, `B4`) From Flat SQL to Graph + Real Constraints
* **File:** `agent/first_milestones/tools/pathway_router.py`
* **Graph-backed candidate traversal (`C3`):**
  - Query `a4i_early_intervention.ReferralGraph` (prospective `-{2,4}->` traversal without `case_chain_id` correlation) or verified `ReferralHandoff` edge statistics alongside `pediatric_and_ei_provider_directory` + `ST_DISTANCE` to `acs_under5_tract_demographics.tract_geom` (strictly excluding `audit_*`).
  - Enforce `requires_bilingual` dynamically (only filter `bilingual_services_listed = TRUE` when `requires_bilingual=True`).
  - Rank **Top 3–4 non-redundant pathways** clearing `<= max_total_days` (or surface an explicit `EXCEEDS_45D_ESCALATION_NEEDED` flag if none clear 45 days), attaching transparent score components and per-hop `ehr_electronic_portal` vs. `paper_fax` reliability stats.
* **Tract `no_vehicle_rate` check (`B3`, line 221):**
  - Fetch `no_vehicle_rate` for `home_tract_geoid` from `acs_under5_tract_demographics` and trigger the soft `5.0 km` expanded-search guardrail whenever `has_vehicle is False` **or** `no_vehicle_rate >= 0.15` (per `feature_spec_nic.md` Section 5.1).
* **Advisory Packet Check (`B4`, lines 23–93):**
  - Change `"BLOCKING"` / `"BLOCKED_MISSING_DATA"` labels to advisory warnings (`"WARNING_MISSING_DATA"`) so the tool flags missing fields without blocking coordinator workflow.

### 2.3 Connect `server.py` to Real ADK `Runner` + Live `/healthz` + `B5` Payload
* **File:** `agent/server.py`
* **Replace hardcoded `if/elif` router (lines 83–221):**
  - Wire `POST /api/chat` and `POST /api/chat/stream` through `google.adk.runners.Runner` + `InMemorySessionService` invoking `root_agent` (`first_milestones_coordinator`), capturing tool outputs into `structured_brief` (including `avoided_bounce_chain` and `visual_graph_diff` for `B5`) and returning Gemini's live response (removing the hardcoded *"Magnolia Child Development Center / 33 days"* caregiver note).
* **Live `/healthz` check (lines 72–80):**
  - Run a lightweight BigQuery check (`SELECT 1` + `INFORMATION_SCHEMA.TABLES` / `ReferralGraph` verification) and return actual connectivity status alongside `target_state` and `dataset`.

---

## Phase 3 (P2): Cleanup & Optional UI Integration Hooks

1. **Git Hygiene:** Remove tracked binary `agent/.adk/session.db` (`git rm --cached agent/.adk/session.db`) and add `agent/.adk/` to `.gitignore`.
2. **Initial Age-Wrap Guardrail:** In any chain-level query or case loader, always extract initial `child_age_months` from `hop_sequence = 1` (prevents the synthetic `32 -> 9` age-wrap bug on `CHAIN-MS-023`).
3. **Custom Web UI Hooks (from `docs/feature_spec_merged.md`, once P0/P1 pass):**
   - Extend `schemas.py` with `candidate_pathways` (Top 3–4 ranked options), `priority_tag`, `bubble_stats`, and `route_scorecard`.
   - Add `/api/cases` (`GET`, `POST`, `PATCH`) in `server.py` backed by a lightweight JSON/in-memory store pre-seeded with MS's 44 `CHAIN-MS-*` cases to power the 3 left-panel intake modes, Social Worker Notes panel, and In-Progress/Completion screen.

---

## Verification Checklist

- [ ] **Live BigQuery Tool Smoke Test:** Run `trace_breached_chains("MS")`, `diagnose_bounce_hubs("SYN-PROV-MS-012")`, `find_compliant_pathways("28049003500", 32, True, True, False)`, `run_post_output_equity_audit("MS")`, and `simulate_network_fix(["SYN-PROV-MS-011", "SYN-PROV-MS-012"])` against live `a4i_early_intervention` with zero `Unrecognized name` or `NameError` failures.
- [ ] **MCP Verification:** Confirm `get_bigquery_mcp_toolset()` attaches cleanly to `first_milestones_coordinator` and executes a read-only lookup (`list_table_ids` or NSCH statewide query).
- [ ] **ADK Runner & Server Test:** Run `pytest agent/test_suite.py` and verify `GET /healthz`, `POST /api/chat`, and `POST /api/chat/stream` return live Gemini markdown + populated `structured_brief` (zero hardcoded Magnolia/Pine Belt text).
- [ ] **Rigor & `audit_*` Firewall Check:** Confirm `v_acs_routing_safe` exists and excludes all 5 `audit_*` columns, `pathway_router.py` reads only `v_acs_routing_safe`, any root-level MCP `execute_sql` call referencing `audit_` or `SELECT * FROM ...acs_under5_tract_demographics` is hard-rejected by `before_tool_callback` (or `execute_sql` is scoped exclusively to `EquityAndBriefAgent`), zero `limited_english_rate` filters exist, 100% `[Synthetic]` disclosures appear, and initial age is read from `hop_sequence = 1`.
