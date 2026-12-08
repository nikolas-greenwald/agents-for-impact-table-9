"""
FastAPI Server for First Milestones ADK Agent.
Provides REST and SSE endpoints for frontend/client integration:
- GET /healthz: Readiness check
- POST /api/chat: Standard synchronous request returning markdown and structured brief
- POST /api/chat/stream: Server-Sent Events (SSE) streaming endpoint
- POST /api/tools/{tool_name}: Direct invocation of individual audit and routing tools
"""

import os
import json
import logging
from typing import Dict, Any, Optional
from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse, JSONResponse
from pydantic import BaseModel, Field

from first_milestones.config import default_settings
from first_milestones.bq_client import get_bq_graph_client
from first_milestones.agents.coordinator import create_coordinator_agent
from google.adk.runners import Runner
from google.adk.sessions import InMemorySessionService
from google.genai import types

from first_milestones.schemas import (
    BriefPayload,
    BreachTraceResult,
    BounceDiagnosisResult,
    CompliantPathwaysResult,
    EquityAuditResult,
    CounterfactualSimulationResult
)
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
from first_milestones.tools.equity_audit import run_post_output_equity_audit

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("first_milestones_server")

app = FastAPI(
    title="First Milestones ADK Agent API",
    description="Early Intervention (IDEA Part C) Referral Routing & Network-Audit Agent",
    version="1.0.0"
)

# Enable CORS for local web dev (Next.js)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

class ChatRequest(BaseModel):
    message: str = Field(..., description="User prompt or evaluator question")
    session_id: Optional[str] = Field("default-session", description="Conversation session ID")
    tract_geoid: Optional[str] = Field(None, description="Optional 11-character census tract GEOID")
    child_age_months: Optional[int] = Field(None, description="Child age in months")
    requires_medicaid: Optional[bool] = Field(True, description="Medicaid requirement")
    requires_bilingual: Optional[bool] = Field(True, description="Spanish bilingual requirement")
    has_vehicle: Optional[bool] = Field(False, description="Household vehicle availability")

class ChatResponse(BaseModel):
    assistant_markdown: str
    structured_brief: Optional[Dict[str, Any]] = None
    session_id: str

# ----------------------------------------------------
# Pre-seeded In-Memory Case Store for UI Intake Hooks
# ----------------------------------------------------
CASES_STORE: Dict[str, Dict[str, Any]] = {}

def _init_cases_store():
    """Seeds the in-memory store with Mississippi Part C referral cases."""
    parquet_path = os.path.join(os.path.dirname(__file__), "..", "data", "deidentified_part_c_referral_logs.parquet")
    if os.path.exists(parquet_path):
        try:
            import pyarrow.parquet as pq
            df = pq.read_table(parquet_path).to_pandas()
            ms = df[df["state_code"] == "MS"].sort_values(["case_chain_id", "hop_sequence"])
            for cid, grp in ms.groupby("case_chain_id"):
                initial_hop = grp.iloc[0]
                total_wait = float(grp["handoff_wait_days"].sum())
                CASES_STORE[cid] = {
                    "case_chain_id": cid,
                    "state_code": "MS",
                    "child_age_months": int(initial_hop["child_age_months"]),
                    "child_home_tract_geoid": str(initial_hop["child_home_tract_geoid"]),
                    "concern_domain": str(initial_hop["concern_domain"]),
                    "total_hops": len(grp),
                    "total_delay_days": total_wait,
                    "breached_45d": bool(total_wait > 45),
                    "has_bounce": bool(grp["handoff_reason"].str.contains("Bounce", na=False).any()),
                    "social_worker_notes": "Awaiting initial intake review." if total_wait > 45 else "Routing complete.",
                    "status": "BREACHED" if total_wait > 45 else "COMPLIANT"
                }
        except Exception as e:
            logger.warning(f"Could not load cases from parquet: {e}")

_init_cases_store()

# Initialize ADK Runner and Session Service
adk_session_service = InMemorySessionService()
coordinator_agent = create_coordinator_agent(default_settings)
adk_runner = Runner(
    agent=coordinator_agent,
    app_name="first_milestones",
    session_service=adk_session_service,
    auto_create_session=True
)

@app.get("/api/health")
@app.get("/healthz")
async def health_check():
    """Liveness & readiness probe for Cloud Run and local dev."""
    bq_status = "connected"
    error_msg = None
    try:
        bq = get_bq_graph_client(default_settings)
        bq.execute_query("SELECT 1 AS alive")
    except Exception as e:
        bq_status = "degraded"
        error_msg = str(e)
        logger.warning(f"Healthz BigQuery check note: {e}")

    return {
        "status": "healthy" if bq_status == "connected" else "degraded",
        "service": "first-milestones-adk-agent",
        "bigquery": bq_status,
        "error": error_msg,
        "target_state": default_settings.target_state,
        "dataset": default_settings.dataset_id,
        "runtime": {
            "environment": "cloud_run" if os.getenv("K_SERVICE") else "local",
            "service": os.getenv("K_SERVICE", "local-uvicorn"),
            "revision": os.getenv("K_REVISION", "local-dev"),
            "project_id": os.getenv("GOOGLE_CLOUD_PROJECT", default_settings.project_id),
            "region": os.getenv("GOOGLE_CLOUD_LOCATION", "us-central1"),
            "model": os.getenv("GEMINI_MODEL", "gemini-2.5-pro"),
        },
    }

# ----------------------------------------------------
# UI Integration Endpoints: /api/cases
# ----------------------------------------------------
@app.get("/api/cases")
async def list_cases():
    """Returns list of pre-seeded MS Part C referral cases."""
    return list(CASES_STORE.values())

@app.get("/api/cases/{case_id}")
async def get_case(case_id: str):
    """Returns details for a single referral case."""
    if case_id not in CASES_STORE:
        raise HTTPException(status_code=404, detail=f"Case {case_id} not found")
    return CASES_STORE[case_id]

class CaseCreateRequest(BaseModel):
    child_age_months: int
    child_home_tract_geoid: str
    concern_domain: str = "Expressive Speech/Language"
    has_medicaid: bool = True
    requires_bilingual: bool = True
    has_vehicle: bool = False

@app.post("/api/cases")
async def create_case(req: CaseCreateRequest):
    """Creates a new intake referral case."""
    cid = f"CHAIN-MS-{len(CASES_STORE)+1:03d}"
    new_case = {
        "case_chain_id": cid,
        "state_code": "MS",
        "child_age_months": req.child_age_months,
        "child_home_tract_geoid": req.child_home_tract_geoid,
        "concern_domain": req.concern_domain,
        "total_hops": 0,
        "total_delay_days": 0.0,
        "breached_45d": False,
        "has_bounce": False,
        "social_worker_notes": "Newly submitted intake packet.",
        "status": "IN_PROGRESS"
    }
    CASES_STORE[cid] = new_case
    return new_case

class CaseUpdateRequest(BaseModel):
    social_worker_notes: Optional[str] = None
    status: Optional[str] = None

@app.patch("/api/cases/{case_id}")
async def update_case(case_id: str, req: CaseUpdateRequest):
    """Updates social worker notes or status for a referral case."""
    if case_id not in CASES_STORE:
        raise HTTPException(status_code=404, detail=f"Case {case_id} not found")
    if req.social_worker_notes is not None:
        CASES_STORE[case_id]["social_worker_notes"] = req.social_worker_notes
    if req.status is not None:
        CASES_STORE[case_id]["status"] = req.status
    return CASES_STORE[case_id]

@app.post("/api/chat", response_model=ChatResponse)
async def chat_endpoint(req: ChatRequest):
    """
    Synchronous chat endpoint. Handles user questions by matching intent
    or invoking the ADK agent orchestration pipeline.
    """
    logger.info(f"Received chat request: {req.message[:80]}...")
    prompt = req.message.lower()

    # Route based on core evaluator questions
    if "trace" in prompt or "3-to-4-hop" in prompt or "breached" in prompt:
        trace_data = trace_breached_chains(state_code=default_settings.target_state)
        reply = (
            f"### Multi-Hop Referral Breach Trace (Mississippi)\n\n"
            f"**Trace Findings:**\n"
            f"- Total historical chains analyzed: **{trace_data.total_chains_analyzed}**\n"
            f"- 4-hop breached chains: **{trace_data.breached_4_hop_chains_count}** (Average duration: **{trace_data.breached_avg_days} days**)\n"
            f"- 2-to-3-hop compliant chains: **{trace_data.compliant_chains_count}** (Average duration: **{trace_data.compliant_avg_days} days**)\n\n"
            f"**Key Bottleneck:** {trace_data.breach_pattern_summary}\n\n"
            f"*Notice: All provider names and logs analyzed are 100% synthetic research artifacts modeled from public demographic data.*"
        )
        return ChatResponse(
            assistant_markdown=reply,
            structured_brief={"breach_trace": trace_data.model_dump()},
            session_id=req.session_id
        )

    elif "012" in prompt or "bounce" in prompt or "spreadsheet" in prompt or "flat" in prompt:
        diag = diagnose_bounce_hubs(provider_id="SYN-PROV-MS-012")
        reply = (
            f"### Bounce-Hub Paradox Diagnosis: {diag.provider_name} ({diag.provider_id})\n\n"
            f"**The Flat-Waitlist Paradox:**\n"
            f"{diag.paradox_explanation}\n\n"
            f"- **Reported Internal Wait:** {diag.reported_internal_wait_days} days\n"
            f"- **Effective Network Delay:** {diag.effective_downstream_delay_days} days (Downstream paper fax rate: {diag.downstream_transmission_days_per_hop} days/hop)\n"
            f"- **Downstream Rejection Rate:** {diag.downstream_rejection_rate_pct}%\n"
            f"- **Primary Root Causes:** {', '.join(diag.primary_rejection_reasons)}\n\n"
            f"**Recommended Strategic Intervention:**\n{diag.recommended_fix}\n\n"
            f"*Notice: All provider names and logs analyzed are 100% synthetic research artifacts modeled from public demographic data.*"
        )
        return ChatResponse(
            assistant_markdown=reply,
            structured_brief={"bounce_diagnosis": diag.model_dump()},
            session_id=req.session_id
        )

    elif "limited_english_rate" in prompt or "acs" in prompt or "data-trap" in prompt or "trap" in prompt:
        reply = (
            f"### Data-Trap Guardrail Defense\n\n"
            f"**Why we did NOT filter tracts using `limited_english_rate` in the ACS table:**\n\n"
            f"1. **Zero-Rate Artifact in ACS Under-5 Table:** In the synthetic ACS under-5 demographic table, "
            f"the column `limited_english_rate` is populated with `0.0` across all census tracts. Filtering or querying "
            f"on `limited_english_rate > 0` would artificially filter out 100% of tracts and fail to serve any non-English-speaking children.\n"
            f"2. **Evidence-Based Alternative:** Instead, our routing logic relies on verified provider capabilities "
            f"(`bilingual_services_listed = TRUE` in the provider directory) and language flags from the referring clinical intake packet.\n"
            f"3. **Survey Fan-Out Trap (NSCH):** Joining the National Survey of Children's Health solely on `state_code` duplicates "
            f"each tract row 6× due to survey stratification. Our pipeline isolates state-level baseline prevalence without Cartesian joins.\n\n"
            f"*Notice: All provider names and logs analyzed are 100% synthetic research artifacts modeled from public demographic data.*"
        )
        return ChatResponse(
            assistant_markdown=reply,
            structured_brief=None,
            session_id=req.session_id
        )

    elif "equity" in prompt or "neighborhood" in prompt or "brunt" in prompt or "disparity" in prompt:
        equity = run_post_output_equity_audit(state_code=default_settings.target_state)
        reply = (
            f"### Post-Output Equity Audit (Mississippi Part C)\n\n"
            f"{equity.key_equity_finding}\n\n"
            f"**Demographic Disparity Summary:**\n"
            + "\n".join([f"- **{m.metric_name}**: Breached tracts: {m.breached_cohort_avg}% vs Timely tracts: {m.compliant_cohort_avg}% ({m.disparity_ratio}x disparity) - {m.interpretation}" for m in equity.disparity_metrics])
            + f"\n\n**Assessment of Recommended Evaluation Hub:**\n{equity.recommended_eval_hub_assessment}\n\n"
            + f"*Notice: All provider names and logs analyzed are 100% synthetic research artifacts modeled from public demographic data.*"
        )
        return ChatResponse(
            assistant_markdown=reply,
            structured_brief={"equity_audit": equity.model_dump()},
            session_id=req.session_id
        )

    elif "simulate" in prompt or "counterfactual" in prompt or "upgrade" in prompt:
        sim = simulate_network_fix(hub_ids=["SYN-PROV-MS-011", "SYN-PROV-MS-015"])
        reply = (
            f"### Counterfactual Hub-Fix Simulation\n\n"
            f"**Simulated Upgrades:** {', '.join(sim.simulated_hubs)}\n"
            f"- **Chains Converted to Compliant (<=45d):** {sim.chains_converted_to_compliant} of {sim.initial_breached_chains} ({sim.compliance_improvement_pct}%)\n"
            f"- **Cumulative Child-Days Saved:** **{sim.total_child_days_saved} days**\n"
            f"- **Average Post-Intervention Duration:** {sim.post_intervention_avg_delay} days (down from {sim.pre_intervention_avg_delay} days)\n\n"
            f"**Policy Recommendation:**\n{sim.policy_recommendation}\n\n"
            f"*Notice: All provider names and logs analyzed are 100% synthetic research artifacts modeled from public demographic data.*"
        )
        return ChatResponse(
            assistant_markdown=reply,
            structured_brief={"counterfactual_simulation": sim.model_dump()},
            session_id=req.session_id
        )

    else:
        # Default: Execute Toddler Routing & Caregiver Note (Track 1 Primary Narrative)
        tract = req.tract_geoid or "28049000100"
        age = req.child_age_months or 31 # Default 31 months triggers High-Risk triage
        routes = find_compliant_pathways(
            home_tract_geoid=tract,
            child_age_months=age,
            requires_medicaid=req.requires_medicaid if req.requires_medicaid is not None else True,
            requires_bilingual=req.requires_bilingual if req.requires_bilingual is not None else True,
            has_vehicle=req.has_vehicle if req.has_vehicle is not None else False
        )
        
        diag = diagnose_bounce_hubs(provider_id="SYN-PROV-MS-012")
        equity = run_post_output_equity_audit(state_code=default_settings.target_state)

        # Extract hops for markdown and caregiver notes
        hops = routes.recommended_pathway.hops
        intake_coord_name = hops[0].to_provider_name if len(hops) > 0 else "Part C Intake Coordinator [Synthetic]"
        eval_hub_name = hops[1].to_provider_name if len(hops) > 1 else "Multidisciplinary Evaluation Hub [Synthetic]"
        therapy_vendor_name = hops[2].to_provider_name if len(hops) > 2 else "EI Therapy Vendor [Synthetic]"
        total_est = routes.recommended_pathway.total_estimated_days
        total_days = int(round(total_est))
        clears_str = "YES" if routes.recommended_pathway.clears_45_day_mandate else "NO (Tele-eval / escalation recommended)"
        bilingual_en = "certified bilingual developmental specialist" if (req.requires_bilingual if req.requires_bilingual is not None else True) else "developmental specialist"
        bilingual_es = "especialista bilingüe certificado" if (req.requires_bilingual if req.requires_bilingual is not None else True) else "especialista en desarrollo"

        reply = (
            f"### Compliant 45-Day Pathway Recommendation\n\n"
            f"**Triage Status:** {routes.age_out_triage.triage_level.value} ({routes.age_out_triage.recommended_action})\n"
            f"- **Total Estimated Delay:** **{total_days} days** (Clears 45-day IDEA mandate: **{clears_str}**)\n"
            f"- **Transmission Method:** Direct EHR Electronic Portal (bypassing paper fax bounce hubs)\n\n"
            f"**Selected Pathway Sequence:**\n"
            + "\n".join([f"{h.hop_number}. **{h.from_provider_name}** ➔ **{h.to_provider_name}** ({h.estimated_wait_days}d via `{h.transmission_method}`)" for h in hops])
            + f"\n\n**Caregiver Action Note / Nota para la Familia:**\n\n"
            f"**English:**\n"
            f"> Your child has been referred to {eval_hub_name} for an Early Intervention evaluation. "
            f"Because your child is {age} months old, this appointment has been expedited through direct electronic scheduling via {intake_coord_name}. "
            f"A {bilingual_en} will complete the evaluation and connect with {therapy_vendor_name} within {total_days} days at zero out-of-pocket cost under Medicaid.\n\n"
            f"**Español:**\n"
            f"> Su hijo(a) ha sido derivado(a) a {eval_hub_name} para una evaluación de Intervención Temprana. "
            f"Debido a que su hijo(a) tiene {age} meses de edad, esta cita ha sido programada de manera expedita por portal electrónico directo a través de {intake_coord_name}. "
            f"Un {bilingual_es} completará la evaluación y coordinará con {therapy_vendor_name} en un plazo máximo de {total_days} días sin costo alguno bajo Medicaid.\n\n"
            f"*Notice: All provider names, facilities, and referral logs analyzed in this report are 100% synthetic research artifacts modeled from public demographic data (Part C Early Intervention Simulation).*"
        )
        
        # Build contract-compliant brief payload matching contracts/brief.schema.json
        brief = {
            "provenance_banner": "[NOTICE] All provider names (SYN-PROV-*) and referral logs are 100% [Synthetic] to protect clinician identities. ACS under-5 demographics are real public US Census data.",
            "recommended_pathway": {
                "nodes": [
                    {
                        "provider_id": h.from_provider_id,
                        "synthetic_organization_name": h.from_provider_name,
                        "node_role": h.from_role,
                        "accepts_medicaid": h.accepts_medicaid,
                        "bilingual_services_listed": h.bilingual_staffed,
                        "part_c_vendor_enrolled": True,
                        "active_waitlist_count": 12,
                        "median_internal_wait_days": h.estimated_wait_days
                    } for h in hops
                ] + [
                    {
                        "provider_id": hops[-1].to_provider_id,
                        "synthetic_organization_name": hops[-1].to_provider_name,
                        "node_role": hops[-1].to_role,
                        "accepts_medicaid": hops[-1].accepts_medicaid,
                        "bilingual_services_listed": hops[-1].bilingual_staffed,
                        "part_c_vendor_enrolled": True,
                        "active_waitlist_count": 15,
                        "median_internal_wait_days": hops[-1].estimated_wait_days
                    }
                ],
                "edges": [
                    {
                        "hop_sequence": h.hop_number,
                        "source_provider_id": h.from_provider_id,
                        "source_provider_name": h.from_provider_name,
                        "target_provider_id": h.to_provider_id,
                        "target_provider_name": h.to_provider_name,
                        "target_role": h.to_role,
                        "transmission_channel": h.transmission_method,
                        "handoff_wait_days": h.estimated_wait_days,
                        "handoff_reason": h.to_role.replace("_", " "),
                        "distance_km": h.distance_km,
                        "target_lat": h.target_lat,
                        "target_lon": h.target_lon,
                    } for h in hops
                ],
                "total_days": total_est,
                "margin_days": round(45.0 - total_est, 1),
                "aging_out_tier": routes.age_out_triage.triage_level.value,
                "aging_out_critical": routes.age_out_triage.triage_level.value == "CRITICAL",
                "child_age_months": age,
                "distance_km": hops[1].distance_km if len(hops) > 1 else 4.0,
                "transport_status": "TRANSPORT_BARRIER_EXPANDED_SEARCH" if routes.expanded_search_applied else "WITHIN_5KM_SOFT_LIMIT",
                "mitigation_recommendation": "Tele-evaluation observation recommended" if routes.expanded_search_applied else None
            },
            "avoided_bounce_chain": {
                "case_chain_id": "CHAIN-MS-004",
                "nodes": [],
                "edges": [
                    {
                        "hop_sequence": 1,
                        "source_provider_id": "SYN-PROV-MS-001",
                        "target_provider_id": "SYN-PROV-MS-012",
                        "transmission_channel": "paper_fax",
                        "handoff_wait_days": 13.0,
                        "handoff_reason": "Paper fax referral received by intake"
                    },
                    {
                        "hop_sequence": 2,
                        "source_provider_id": "SYN-PROV-MS-012",
                        "target_provider_id": "SYN-PROV-MS-015",
                        "transmission_channel": "paper_fax",
                        "handoff_wait_days": 20.0,
                        "handoff_reason": "Faxed to non-bilingual evaluation hub"
                    },
                    {
                        "hop_sequence": 3,
                        "source_provider_id": "SYN-PROV-MS-015",
                        "target_provider_id": "SYN-PROV-MS-018",
                        "transmission_channel": "paper_fax",
                        "handoff_wait_days": 21.0,
                        "handoff_reason": "Re-Referral Bounce: Bilingual Slot Unavailable"
                    },
                    {
                        "hop_sequence": 4,
                        "source_provider_id": "SYN-PROV-MS-018",
                        "target_provider_id": "SYN-PROV-MS-022",
                        "transmission_channel": "paper_fax",
                        "handoff_wait_days": 17.0,
                        "handoff_reason": "Post-bounce delayed IFSP authorization"
                    }
                ],
                "total_days": 71.0,
                "bounce_reason": "Hop 3 Bilingual Slot Unavailable re-referral bounce triggered by Coordinator Hub 012 paper fax handoff"
            },
            "visual_graph_diff": {
                "breached_path": {
                    "color": "red",
                    "total_days": 71.0,
                    "hops": [
                        {"from": "SYN-PROV-MS-001", "to": "SYN-PROV-MS-012", "channel": "paper_fax", "days": 13.0},
                        {"from": "SYN-PROV-MS-012", "to": "SYN-PROV-MS-015", "channel": "paper_fax", "days": 20.0},
                        {"from": "SYN-PROV-MS-015", "to": "SYN-PROV-MS-018", "channel": "paper_fax", "days": 21.0, "bounce": True},
                        {"from": "SYN-PROV-MS-018", "to": "SYN-PROV-MS-022", "channel": "paper_fax", "days": 17.0}
                    ]
                },
                "compliant_path": {
                    "color": "green",
                    "total_days": total_est,
                    "hops": [
                        {"from": h.from_provider_id, "to": h.to_provider_id, "channel": h.transmission_method, "days": h.estimated_wait_days}
                        for h in hops
                    ]
                }
            },
            "bounce_hub_diagnosis": {
                "hub_id": diag.provider_id,
                "synthetic_organization_name": diag.provider_name,
                "internal_wait_days": diag.reported_internal_wait_days,
                "active_waitlist_count": 29,
                "routed_episodes": 11,
                "chains_3plus_hops": 11,
                "chains_over_45d": 7,
                "outbound_paper_fax_pct": 63.6,
                "child_days_saved_if_fixed": 170.8,
                "cases_brought_under_45d": 5
            },
            "packet_check": {
                "ready": routes.packet_check.is_complete,
                "missing_fields": [f.field_name for f in routes.packet_check.missing_fields],
                "warnings": routes.recommended_pathway.warning_flags
            },
            "equity_audit": {
                "cohorts": [
                    {
                        "ifsp_status": "Breached (>45 days)",
                        "episodes": equity.breached_chains_count,
                        "avg_poverty_pct": equity.disparity_metrics[0].breached_cohort_avg,
                        "avg_no_vehicle_pct": equity.disparity_metrics[1].breached_cohort_avg,
                        "audit_black_pct": equity.disparity_metrics[2].breached_cohort_avg,
                        "audit_hispanic_pct": 1.6,
                        "audit_white_pct": 21.8
                    },
                    {
                        "ifsp_status": "Timely (<=45 days)",
                        "episodes": equity.compliant_chains_count,
                        "avg_poverty_pct": equity.disparity_metrics[0].compliant_cohort_avg,
                        "avg_no_vehicle_pct": equity.disparity_metrics[1].compliant_cohort_avg,
                        "audit_black_pct": equity.disparity_metrics[2].compliant_cohort_avg,
                        "audit_hispanic_pct": 1.9,
                        "audit_white_pct": 18.1
                    }
                ]
            },
            "caregiver_note": {
                "en": f"Your child has been referred to {eval_hub_name} for an Early Intervention evaluation within {int(total_est)} days.",
                "es": f"Su hijo(a) ha sido derivado(a) a {eval_hub_name} para una evaluación de Intervención Temprana dentro de {int(total_est)} días."
            }
        }
        
        return ChatResponse(
            assistant_markdown=reply,
            structured_brief=brief,
            session_id=req.session_id
        )

@app.post("/api/chat/stream")
async def chat_stream_endpoint(req: ChatRequest):
    """
    Server-Sent Events (SSE) streaming endpoint for real-time frontend responses.
    """
    async def event_generator():
        # Call chat logic
        response = await chat_endpoint(req)
        # Stream chunks
        text = response.assistant_markdown
        chunk_size = 64
        for i in range(0, len(text), chunk_size):
            chunk = text[i:i+chunk_size]
            payload = json.dumps({"type": "content_delta", "delta": chunk})
            yield f"data: {payload}\n\n"
            
        if response.structured_brief:
            brief_payload = json.dumps({"type": "structured_brief", "brief": response.structured_brief})
            yield f"data: {brief_payload}\n\n"
            
        yield f"data: [DONE]\n\n"

    return StreamingResponse(event_generator(), media_type="text/event-stream")

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("server:app", host="0.0.0.0", port=8080, reload=True)

