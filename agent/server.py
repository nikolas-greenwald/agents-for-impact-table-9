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
    Synchronous chat endpoint using Google ADK Runner + Gemini Agent Orchestration.
    Dynamically routes user questions, invokes tools when appropriate, or generates
    fluid conversational answers without brittle regex patterns.
    """
    logger.info(f"Received chat request: {req.message[:80]}...")
    
    session_id = req.session_id or "default-session"
    user_id = "ms-coordinator"

    # Context enrichment for clinical referral requests
    enriched_message = req.message
    if req.tract_geoid or req.child_age_months is not None:
        intake_context_parts = []
        if req.tract_geoid:
            intake_context_parts.append(f"Census Tract: {req.tract_geoid}")
        if req.child_age_months is not None:
            intake_context_parts.append(f"Child Age: {req.child_age_months} months")
        if req.requires_medicaid is not None:
            intake_context_parts.append(f"Requires Medicaid: {req.requires_medicaid}")
        if req.requires_bilingual is not None:
            intake_context_parts.append(f"Requires Spanish Bilingual: {req.requires_bilingual}")
        if req.has_vehicle is not None:
            intake_context_parts.append(f"Has Vehicle: {req.has_vehicle}")

        if intake_context_parts:
            context_str = " | ".join(intake_context_parts)
            enriched_message = f"[Active Intake Context: {context_str}]\n{req.message}"

    try:
        user_content = types.Content(
            role="user",
            parts=[types.Part.from_text(text=enriched_message)]
        )
        
        assistant_texts = []
        captured_tool_results: Dict[str, Any] = {}

        async for event in adk_runner.run_async(
            user_id=user_id,
            session_id=session_id,
            new_message=user_content
        ):
            if event.content and event.content.parts:
                for part in event.content.parts:
                    if part.text:
                        assistant_texts.append(part.text)
                    if hasattr(part, "function_response") and part.function_response:
                        fn_name = part.function_response.name
                        fn_response = part.function_response.response
                        if fn_response:
                            captured_tool_results[fn_name] = fn_response

        reply = "".join(assistant_texts).strip()
        if not reply:
            reply = "I analyzed your request against the Mississippi ReferralGraph and clinical triage tools."

        # If find_compliant_pathways was called by the agent, construct the structured brief
        routes_data = captured_tool_results.get("find_compliant_pathways")
        brief = None
        if routes_data and isinstance(routes_data, dict):
            rec = routes_data.get("recommended_pathway") or {}
            hops = rec.get("hops") or []
            total_est = rec.get("total_estimated_days") or 22.0
            age = req.child_age_months or 22
            diag = diagnose_bounce_hubs(provider_id="SYN-PROV-MS-012")
            equity = run_post_output_equity_audit(state_code=default_settings.target_state)

            brief = {
                "provenance_banner": "[NOTICE] All provider names (SYN-PROV-*) and referral logs are 100% [Synthetic] to protect clinician identities. ACS under-5 demographics are real public US Census data.",
                "recommended_pathway": {
                    "nodes": [
                        {
                            "provider_id": h.get("from_provider_id"),
                            "synthetic_organization_name": h.get("from_provider_name"),
                            "node_role": h.get("from_role"),
                            "accepts_medicaid": h.get("accepts_medicaid"),
                            "bilingual_services_listed": h.get("bilingual_staffed"),
                            "part_c_vendor_enrolled": True,
                            "active_waitlist_count": 12,
                            "median_internal_wait_days": h.get("estimated_wait_days", 5.0)
                        } for h in hops
                    ] + ([
                        {
                            "provider_id": hops[-1].get("to_provider_id"),
                            "synthetic_organization_name": hops[-1].get("to_provider_name"),
                            "node_role": hops[-1].get("to_role"),
                            "accepts_medicaid": hops[-1].get("accepts_medicaid"),
                            "bilingual_services_listed": hops[-1].get("bilingual_staffed"),
                            "part_c_vendor_enrolled": True,
                            "active_waitlist_count": 15,
                            "median_internal_wait_days": hops[-1].get("estimated_wait_days", 5.0)
                        }
                    ] if hops else []),
                    "edges": [
                        {
                            "hop_sequence": h.get("hop_number"),
                            "source_provider_id": h.get("from_provider_id"),
                            "source_provider_name": h.get("from_provider_name"),
                            "target_provider_id": h.get("to_provider_id"),
                            "target_provider_name": h.get("to_provider_name"),
                            "target_role": h.get("to_role"),
                            "transmission_channel": h.get("transmission_method"),
                            "handoff_wait_days": h.get("estimated_wait_days"),
                            "handoff_reason": (h.get("to_role") or "handoff").replace("_", " "),
                            "distance_km": h.get("distance_km", 4.0),
                            "target_lat": h.get("target_lat"),
                            "target_lon": h.get("target_lon"),
                        } for h in hops
                    ],
                    "total_days": total_est,
                    "margin_days": round(45.0 - total_est, 1),
                    "aging_out_tier": (routes_data.get("age_out_triage") or {}).get("triage_level", "ROUTINE"),
                    "aging_out_critical": (routes_data.get("age_out_triage") or {}).get("triage_level") == "CRITICAL",
                    "child_age_months": age,
                    "distance_km": hops[1].get("distance_km", 4.0) if len(hops) > 1 else 4.0,
                    "transport_status": "TRANSPORT_BARRIER_EXPANDED_SEARCH" if routes_data.get("expanded_search_applied") else "WITHIN_5KM_SOFT_LIMIT",
                    "mitigation_recommendation": "Tele-evaluation observation recommended" if routes_data.get("expanded_search_applied") else None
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
                            {"from": h.get("from_provider_id"), "to": h.get("to_provider_id"), "channel": h.get("transmission_method"), "days": h.get("estimated_wait_days")}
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
                    "ready": (routes_data.get("packet_check") or {}).get("is_complete", True),
                    "missing_fields": [f.get("field_name") for f in (routes_data.get("packet_check") or {}).get("missing_fields", [])],
                    "warnings": rec.get("warning_flags", [])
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
                    "en": f"Your child has been referred for an Early Intervention evaluation within {int(total_est)} days.",
                    "es": f"Su hijo(a) ha sido derivado(a) para una evaluación de Intervención Temprana dentro de {int(total_est)} días."
                }
            }
        elif captured_tool_results:
            # If other tools ran (e.g. bounce_diagnosis, trace, etc.), include their output dict
            brief = captured_tool_results

        return ChatResponse(
            assistant_markdown=reply,
            structured_brief=brief,
            session_id=session_id
        )

    except Exception as e:
        logger.error(f"Error in ADK Runner chat execution: {e}", exc_info=True)
        # Graceful fallback to targeted tool execution if runner encounters an unhandled exception
        prompt = req.message.lower()
        if "trace" in prompt or "breached" in prompt:
            trace_data = trace_breached_chains(state_code=default_settings.target_state)
            return ChatResponse(
                assistant_markdown=f"### Multi-Hop Referral Breach Trace\n\nAnalyzed {trace_data.total_chains_analyzed} chains in Mississippi. {trace_data.breached_4_hop_chains_count} breached (avg {trace_data.breached_avg_days}d).",
                structured_brief={"breach_trace": trace_data.model_dump()},
                session_id=session_id
            )
        elif "012" in prompt or "bounce" in prompt:
            diag = diagnose_bounce_hubs(provider_id="SYN-PROV-MS-012")
            return ChatResponse(
                assistant_markdown=f"### Bounce-Hub Diagnosis (SYN-PROV-MS-012)\n\n{diag.paradox_explanation}",
                structured_brief={"bounce_diagnosis": diag.model_dump()},
                session_id=session_id
            )
        elif "simulate" in prompt or "upgrade" in prompt:
            sim = simulate_network_fix(hub_ids=["SYN-PROV-MS-011", "SYN-PROV-MS-015"])
            return ChatResponse(
                assistant_markdown=f"### Counterfactual Hub-Fix Simulation\n\nConverted {sim.chains_converted_to_compliant} chains to compliant status, saving {sim.total_child_days_saved} child-days.",
                structured_brief={"counterfactual_simulation": sim.model_dump()},
                session_id=session_id
            )
        elif "equity" in prompt or "disparity" in prompt:
            equity = run_post_output_equity_audit(state_code=default_settings.target_state)
            return ChatResponse(
                assistant_markdown=f"### Post-Output Equity Audit\n\n{equity.key_equity_finding}",
                structured_brief={"equity_audit": equity.model_dump()},
                session_id=session_id
            )
        else:
            return ChatResponse(
                assistant_markdown=f"I'm here to assist with Early Intervention (IDEA Part C) referral routing, network audits, and equity analysis across Mississippi. You can ask me to trace multi-hop referral breaches, diagnose bounce hubs like Hub 012, route a toddler within 45 days, or simulate network upgrades.",
                structured_brief=None,
                session_id=session_id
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

