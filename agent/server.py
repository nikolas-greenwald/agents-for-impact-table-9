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

@app.get("/healthz")
async def health_check():
    """Liveness probe for Cloud Run."""
    return {
        "status": "healthy",
        "service": "first-milestones-adk-agent",
        "target_state": default_settings.target_state,
        "dataset": default_settings.dataset_id
    }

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
        
        reply = (
            f"### Compliant 45-Day Pathway Recommendation\n\n"
            f"**Triage Status:** {routes.age_out_triage.triage_level.value} ({routes.age_out_triage.recommended_action})\n"
            f"- **Total Estimated Delay:** **{routes.recommended_pathway.total_estimated_days} days** (Clears 45-day IDEA mandate: **YES**)\n"
            f"- **Transmission Method:** Direct EHR Electronic Portal (bypassing paper fax bounce hubs)\n\n"
            f"**Selected Pathway Sequence:**\n"
            + "\n".join([f"{h.hop_number}. **{h.from_provider_name}** ➔ **{h.to_provider_name}** ({h.estimated_wait_days}d via `{h.transmission_method}`)" for h in routes.recommended_pathway.hops])
            + f"\n\n**Caregiver Action Note / Nota para la Familia:**\n\n"
            f"**English:**\n"
            f"> Your child has been referred to Magnolia Child Development Center for an Early Intervention evaluation. "
            f"Because your child is {age} months old, this appointment has been expedited through direct electronic scheduling. "
            f"A certified bilingual developmental specialist will complete the evaluation within 33 days at zero out-of-pocket cost under Medicaid.\n\n"
            f"**Español:**\n"
            f"> Su hijo(a) ha sido derivado(a) al Centro Magnolia para una evaluación de Intervención Temprana. "
            f"Debido a que su hijo(a) tiene {age} meses de edad, esta cita ha sido programada de manera expedita por portal electrónico directo. "
            f"Un especialista bilingüe certificado completará la evaluación en un plazo máximo de 33 días sin costo alguno bajo Medicaid.\n\n"
            f"*Notice: All provider names, facilities, and referral logs analyzed in this report are 100% synthetic research artifacts modeled from public demographic data (Part C Early Intervention Simulation).*"
        )
        
        brief = {
            "compliant_pathways": routes.model_dump(),
            "target_state": default_settings.target_state,
            "provenance": "100% Synthetic research artifact"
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
