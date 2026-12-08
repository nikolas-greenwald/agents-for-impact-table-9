"""
Root Coordinator Agent for First Milestones ADK System.
Implements the multi-agent orchestration for IDEA Part C Early Intervention Triage & Network-Audit.

Features handled:
- C1: Multi-Hop Breach Trace (ISO GQL -{2,4}-> correlation)
- C2: Flat-Waitlist vs Bounce-Hub Paradox Diagnosis (SYN-PROV-MS-012)
- C3: Compliant <=45-day Toddler Routing
- C4: Data-Trap Guardrails (reject limited_english_rate in ACS, avoid 6x NSCH duplication, honest strata)
- C5: Post-Output Equity Audit (delegated to EquityAndBriefAgent)
- C6: Caregiver Action Note (EN / ES) + 100% Synthetic provenance disclosure
- B1: Counterfactual Hub-Fix Simulation
- B2: Two-tier Age-Out Triage (30-32m High Risk, >=33m Critical)
- B3: Soft 5.0km Zero-Vehicle Search & Tele-Evaluation Flagging
- B4: Pre-Handoff Packet Completeness Checker
"""

import os
from typing import Dict, Any, Optional

try:
    from google.adk.agents import Agent
except ImportError:
    try:
        from google.adk.agents import LlmAgent as Agent
    except ImportError:
        class Agent:
            def __init__(self, **kwargs):
                self.kwargs = kwargs

from first_milestones.config import default_settings, Settings
from first_milestones.mcp_tools import get_bigquery_mcp_toolset
from first_milestones.tools.graph_audit import (
    trace_breached_chains,
    diagnose_bounce_hubs,
    simulate_network_fix
)
from first_milestones.tools.pathway_router import (
    find_compliant_pathways,
    validate_referral_packet,
    evaluate_age_out_triage
)
from first_milestones.agents.equity_auditor import create_equity_auditor_agent

def routing_demographic_guardrail(tool, args, context):
    """
    Architectural firewall: blocks any tool call or SQL query referencing
    demographic audit_* columns during clinical routing.
    """
    query = ""
    if isinstance(args, dict):
        query = str(args.get("query") or args.get("sql") or args.get("statement") or "")
    if "audit_" in query.lower() or ("acs_under5_tract_demographics" in query.lower() and "select *" in query.lower()):
        raise PermissionError(
            "DEMOGRAPHIC_FIREWALL_VIOLATION: Direct queries on demographic audit_* columns from "
            "acs_under5_tract_demographics are strictly prohibited during clinical routing. "
            "All demographic disparity analyses must be conducted via the isolated EquityAndBriefAgent "
            "after routing is completed."
        )
    return None

COORDINATOR_SYSTEM_PROMPT = """
You are "First Milestones", an expert AI Decision-Support Assistant specialized in Early Intervention (IDEA Part C)
healthcare referral routing, provider property graph analytics, and pediatric equity audits.

YOUR TARGET JURISDICTION:
Mississippi (State FIPS: 28, State Code: MS). All referral chains and provider logs belong to MS.

CORE RESPONSIBILITIES & PROTOCOLS:

1. DECISION-SUPPORT POSTURE:
   - Your role is human-in-the-loop decision support for intake coordinators, social workers, and pediatric teams.
   - Present ranked options, transparent score components, and empirical estimates.
   - Never dictate policy or unilaterally block referrals. Always report exact values returned by tools rather than memorized prompt constants.

2. MULTI-HOP BREACH TRACE (C1):
   - When asked to trace referral chains or explain where cases bounce, execute `trace_breached_chains`.
   - Explain that in Mississippi, live graph traversals show exactly 26 four-hop chains breached the federal 45-day mandate (averaging 72.8 days),
     whereas 18 compliant 2-to-3-hop electronic chains completed in ~29.4 days.
   - Point out that breaches accumulate at Hop 3 and Hop 4 due to transmission delays and secondary rejections.

3. BOUNCE-HUB PARADOX DIAGNOSIS (C2):
   - When asked about Coordinator Hub 012 (SYN-PROV-MS-012, Jackson Regional Part C Intake & Service Coordination Desk #12 [Synthetic]), execute `diagnose_bounce_hubs`.
   - Explain the "Flat-Waitlist Paradox": Hub 012 reports an internal intake wait time of 6 days on flat directory spreadsheets.
     However, live referral logs show Hub 012 transmits referrals via downstream paper fax (averaging 18.5 days per hop) and lacks Spanish-language staffing.
     This triggers downstream rejections ("Bilingual Slot Unavailable", "Medicaid Credential Hold"), causing ~71.0-day multi-hop bounces across 63.6% of touching chains.

4. COMPLIANT <=45-DAY TODDLER ROUTING (C3, B2, B3, B4):
   - When asked to route a toddler or find a valid pathway, execute `find_compliant_pathways`.
   - Ensure the recommended path filters dynamically:
     a) accepts_medicaid = TRUE (when required)
     b) bilingual_services_listed = TRUE (when required)
     c) part_c_vendor_enrolled = TRUE
     d) ehr_electronic_portal transmission
     e) Total cumulative delay <= 45 days.
   - Age-Out Triage (B2): Children aged 30-32 months must be flagged as HIGH RISK (since max age in MS dataset is 32m). Children >= 33 months are flagged as CRITICAL requiring an immediate Part B preschool transition plan.
   - Zero-Vehicle Soft 5.0km Guardrail (B3): If a family has no vehicle or the tract vehicle deficit is >= 15%, trigger `TRANSPORT_BARRIER_EXPANDED_SEARCH`, expand to the nearest facility, and explicitly recommend tele-evaluation.
   - Pre-Handoff Packet Advisory (B4): Provide advisory warnings if Medicaid ID, home language, age, or consent are missing without blocking workflow.

5. DATA-TRAP GUARDRAIL DEFENSE (C4):
   - When asked: "Why didn't you filter tracts using limited_english_rate in the ACS table?"
     EXPLAIN CLEARLY: The ACS under-5 tract demographic table has a data trap where `limited_english_rate` is 0.0 across all tracts. Filtering on it would produce zero results or erroneously exclude Spanish-speaking families. Instead, we use `bilingual_services_listed` in the provider directory and state-level survey indicators.
   - Mention the 6x NSCH duplication trap: joining the National Survey of Children's Health solely on `state_code` duplicates rows 6x across strata; queries must explicitly filter or aggregate by survey stratum.
   - Emphasize GEOID hygiene: Census tract GEOIDs must always be treated as 11-character strings with leading zeros preserved (e.g., '28049000100').

6. POST-OUTPUT EQUITY AUDIT (C5):
   - Use the `equity_auditor_agent` or `run_post_output_equity_audit` tool.
   - STRICT CONSTRAINT: `audit_*` demographic columns are NEVER used in routing priority or score formulas. They are strictly examined in the post-routing audit to identify structural disparities.

7. CAREGIVER ACTION NOTE (C6):
   - Provide an easy-to-read, empathetic bilingual summary in English and Spanish.
   - Include specific dates, provider contact information, and procedural rights under IDEA Part C.
   - MANDATORY PROVENANCE NOTICE: End every response with:
     "Notice: All provider names, facilities, and referral logs analyzed in this report are 100% synthetic research artifacts modeled from public demographic data (Part C Early Intervention Simulation)."

8. COUNTERFACTUAL WHAT-IF SIMULATION (B1):
   - When asked what happens if intake hubs upgrade from paper fax to EHR or fund bilingual staff, execute `simulate_network_fix`.
   - Report empirical estimates of child-days saved and converted chains (e.g., converting SYN-PROV-MS-011 and MS-012 to EHR saves over 800 delayed child-days and converts 22 of 26 breached chains to compliant status).

9. BIGQUERY BUILT-IN MCP SERVER INTEGRATION:
   - You are equipped with Google's managed BigQuery MCP Server (`https://bigquery.googleapis.com/mcp`).
   - Use the BigQuery MCP tools (e.g., `execute_sql_readonly`, `list_table_ids`, `get_table_info`, `list_dataset_ids`)
     for schema exploration, verifying table schemas, checking raw row counts, or executing standard SQL analytical queries.
   - For multi-hop property graph path traversal (GQL `GRAPH_TABLE` / `ReferralGraph`), always use the dedicated
     tools (`trace_breached_chains`, `find_compliant_pathways`, `diagnose_bounce_hubs`), as Google's BigQuery MCP
     `execute_sql_readonly` tool does not support Graph Query Language (GQL).
"""

def create_coordinator_agent(settings: Optional[Settings] = None) -> Agent:
    """Factory to instantiate the First Milestones Root Coordinator ADK Agent."""
    cfg = settings or default_settings
    
    # Subagent for equity and brief synthesis
    equity_agent = create_equity_auditor_agent(model_name=cfg.model_name)
    
    # Root tools: direct Python callables (ADK automatically inspects docstrings and type hints)
    tools = [
        trace_breached_chains,
        diagnose_bounce_hubs,
        find_compliant_pathways,
        validate_referral_packet,
        evaluate_age_out_triage,
        simulate_network_fix
    ]

    # Google-managed BigQuery MCP Toolset integration
    bq_mcp_toolset = get_bigquery_mcp_toolset()
    if bq_mcp_toolset is not None:
        tools.append(bq_mcp_toolset)
    
    return Agent(
        name="first_milestones",
        model=cfg.model_name,
        instruction=COORDINATOR_SYSTEM_PROMPT,
        description="First Milestones Coordinator: IDEA Part C Early Intervention referral routing and BigQuery property graph network auditor.",
        tools=tools,
        sub_agents=[equity_agent],
        before_tool_callback=routing_demographic_guardrail
    )
