"""
Pydantic schemas matching contracts/brief.schema.json and supporting tool results.
"""

from typing import List, Optional, Literal, Dict, Any
from enum import Enum
from pydantic import BaseModel, Field

# ----------------------------------------------------
# 1. Base Schemas matching contracts/brief.schema.json
# ----------------------------------------------------

class CareNodeRef(BaseModel):
    provider_id: str
    synthetic_organization_name: str
    node_role: str
    accepts_medicaid: bool = True
    bilingual_services_listed: bool = False
    part_c_vendor_enrolled: bool = True
    active_waitlist_count: int = 0
    median_internal_wait_days: float = 0.0
    latitude: Optional[float] = None
    longitude: Optional[float] = None

class HandoffEdge(BaseModel):
    hop_sequence: int
    source_provider_id: str
    target_provider_id: str
    transmission_channel: str
    handoff_wait_days: float
    handoff_reason: Optional[str] = None

class RecommendedPathway(BaseModel):
    nodes: List[CareNodeRef]
    edges: List[HandoffEdge]
    total_days: float
    margin_days: float
    aging_out_tier: Literal["NONE", "HIGH_RISK", "CRITICAL"] = "NONE"
    aging_out_critical: bool = False
    child_age_months: int
    distance_km: float
    transport_status: Literal["WITHIN_5KM_SOFT_LIMIT", "TRANSPORT_BARRIER_EXPANDED_SEARCH", "STANDARD_VEHICLE"]
    mitigation_recommendation: Optional[str] = None

class AvoidedBounceChain(BaseModel):
    case_chain_id: str
    nodes: List[CareNodeRef]
    edges: List[HandoffEdge]
    total_days: float
    bounce_reason: str

class GraphHop(BaseModel):
    from_node: str = Field(alias="from")
    to_node: str = Field(alias="to")
    channel: str
    days: float
    bounce: Optional[bool] = None

class VisualPath(BaseModel):
    color: Literal["red", "green"]
    total_days: float
    hops: List[Dict[str, Any]]

class VisualGraphDiff(BaseModel):
    breached_path: VisualPath
    compliant_path: VisualPath

class BounceHubDiagnosis(BaseModel):
    hub_id: str
    synthetic_organization_name: str
    internal_wait_days: float
    active_waitlist_count: int
    routed_episodes: int
    chains_3plus_hops: int
    chains_over_45d: int
    outbound_paper_fax_pct: float
    child_days_saved_if_fixed: Optional[float] = None
    cases_brought_under_45d: Optional[int] = None

class PacketCheck(BaseModel):
    ready: bool
    missing_fields: List[str] = Field(default_factory=list)
    warnings: List[str] = Field(default_factory=list)

class EquityCohort(BaseModel):
    ifsp_status: str
    episodes: int
    avg_poverty_pct: float
    avg_no_vehicle_pct: float
    audit_black_pct: float
    audit_hispanic_pct: float
    audit_white_pct: float

class EquityAudit(BaseModel):
    cohorts: List[EquityCohort]

class CaregiverNote(BaseModel):
    en: str
    es: str

class BriefPayload(BaseModel):
    provenance_banner: str
    recommended_pathway: RecommendedPathway
    avoided_bounce_chain: AvoidedBounceChain
    visual_graph_diff: VisualGraphDiff
    bounce_hub_diagnosis: BounceHubDiagnosis
    packet_check: PacketCheck
    equity_audit: EquityAudit
    caregiver_note: CaregiverNote

# ----------------------------------------------------
# 2. Tool-Level Return Models & Enums (ADK Execution)
# ----------------------------------------------------

class TriageLevel(str, Enum):
    ROUTINE = "ROUTINE"
    HIGH_RISK = "HIGH_RISK"
    CRITICAL = "CRITICAL"

class MissingPacketField(BaseModel):
    field_name: str
    description: str
    criticality: Literal["BLOCKING", "HIGH", "MEDIUM", "LOW"]
    remediation_step: str

class PacketCompletenessCheck(BaseModel):
    is_complete: bool
    readiness_status: str
    missing_fields: List[MissingPacketField] = Field(default_factory=list)
    packet_checklist: Dict[str, bool] = Field(default_factory=dict)

class AgeOutTriage(BaseModel):
    child_age_months: int
    triage_level: TriageLevel
    months_to_age_out: int
    days_to_36_months: int
    recommended_action: str
    accelerated_timeline_required: bool
    transition_steps: List[str] = Field(default_factory=list)

class PathwayHop(BaseModel):
    hop_number: int
    from_provider_id: str
    from_provider_name: str
    to_provider_id: str
    to_provider_name: str
    from_role: str
    to_role: str
    transmission_method: str
    estimated_wait_days: float
    accepts_medicaid: bool
    bilingual_staffed: bool
    distance_km: float
    target_lat: Optional[float] = None
    target_lon: Optional[float] = None

class PathwayOption(BaseModel):
    pathway_id: str
    rank: int
    total_estimated_days: float
    clears_45_day_mandate: bool
    requires_tele_eval: bool
    hops: List[PathwayHop]
    summary_rationale: str
    warning_flags: List[str] = Field(default_factory=list)

class AlternativeOption(BaseModel):
    pathway_id: str
    total_estimated_days: float
    eval_hub_id: str
    eval_hub_name: str
    transmission_method: str
    clears_45_days: bool
    tradeoff_notes: str

class GeoAuditContext(BaseModel):
    census_tract_geoid: str
    poverty_rate: float
    no_vehicle_rate: float

class CompliantPathwaysResult(BaseModel):
    target_state: str
    home_tract_geoid: str
    requires_medicaid: bool
    requires_bilingual: bool
    has_vehicle: bool
    packet_check: PacketCompletenessCheck
    age_out_triage: AgeOutTriage
    recommended_pathway: PathwayOption
    alternative_pathways: List[AlternativeOption] = Field(default_factory=list)
    expanded_search_applied: bool = False
    traversal_graph_context: Dict[str, Any] = Field(default_factory=dict)

class BreachTraceHop(BaseModel):
    hop_number: int
    from_node: str
    to_node: str
    channel: str
    delay_days: float
    bounce_occurred: bool = False
    rejection_reason: Optional[str] = None

class BreachedChainSample(BaseModel):
    case_chain_id: str
    hops_count: int
    total_delay_days: float
    child_home_tract_geoid: str
    hops: List[BreachTraceHop]
    breach_root_cause: str

class BreachTraceResult(BaseModel):
    target_state: str
    total_chains_analyzed: int
    breached_4_hop_chains_count: int
    breached_avg_days: float
    compliant_chains_count: int
    compliant_avg_days: float
    breach_pattern_summary: str
    sample_breached_chains: List[BreachedChainSample]

class BounceDiagnosisResult(BaseModel):
    provider_id: str
    provider_name: str
    role: str
    reported_internal_wait_days: float
    effective_downstream_delay_days: float
    downstream_transmission_days_per_hop: float
    downstream_rejection_rate_pct: float
    primary_rejection_reasons: List[str]
    paradox_explanation: str
    recommended_fix: str

class CohortDisparityMetric(BaseModel):
    metric_name: str
    breached_cohort_avg: float
    compliant_cohort_avg: float
    disparity_ratio: float
    interpretation: str

class TractEquityBreakdown(BaseModel):
    census_tract_geoid: str
    county_name: str
    total_cases: int
    breached_cases: int
    breach_rate_pct: float
    poverty_rate_pct: float
    no_vehicle_rate_pct: float
    predominant_barrier: str

class EquityAuditResult(BaseModel):
    target_state: str
    total_chains_audited: int
    breached_chains_count: int
    compliant_chains_count: int
    disparity_metrics: List[CohortDisparityMetric]
    highest_burden_tracts: List[TractEquityBreakdown]
    key_equity_finding: str
    recommended_eval_hub_assessment: str

class CounterfactualSimulationResult(BaseModel):
    simulated_hubs: List[str]
    intervention_type: str
    initial_breached_chains: int
    chains_converted_to_compliant: int
    compliance_improvement_pct: float
    total_child_days_saved: float
    pre_intervention_avg_delay: float
    post_intervention_avg_delay: float
    policy_recommendation: str
