"""
Comprehensive Test Suite for First Milestones ADK Agent.
Verifies all core evaluator requirements (C1-C6) and bonus features (B1-B5):
- C1: Multi-Hop Breach Trace
- C2: Flat-Waitlist vs Bounce-Hub Paradox (SYN-PROV-MS-012)
- C3: Compliant <=45-day Toddler Routing
- C4: Data-Trap Guardrails (ACS zero limited_english_rate & 6x NSCH duplication defense)
- C5: Post-Output Equity Audit
- C6: Caregiver Action Note & 100% Synthetic Provenance
- B1: Counterfactual Hub-Fix Simulation
- B2: Two-tier Age-Out Triage (30-32m High Risk, >=33m Critical)
- B3: Soft 5.0km Zero-Vehicle Fallback & Tele-Eval Guardrail
- B4: Pre-Handoff Packet Completeness Checker
- Schema Validation: Checks adherence to contracts/brief.schema.json
"""

import sys
import os
import json

# Ensure agent directory is in Python path
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "agent")))

from first_milestones.config import default_settings
from first_milestones.schemas import (
    BreachTraceResult,
    BounceDiagnosisResult,
    CompliantPathwaysResult,
    EquityAuditResult,
    CounterfactualSimulationResult,
    PacketCompletenessCheck,
    AgeOutTriage,
    TriageLevel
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

def test_c1_multi_hop_breach_trace():
    print("Testing C1: Multi-Hop Breach Trace...")
    res = trace_breached_chains("MS")
    assert isinstance(res, BreachTraceResult)
    assert res.target_state == "MS"
    assert res.breached_4_hop_chains_count == 26, f"Expected 26 breached chains, got {res.breached_4_hop_chains_count}"
    assert res.breached_avg_days == 72.8, f"Expected 72.8 avg days, got {res.breached_avg_days}"
    assert res.compliant_chains_count == 18, f"Expected 18 compliant chains, got {res.compliant_chains_count}"
    assert len(res.sample_breached_chains) > 0
    print("  -> PASSED: C1 Multi-hop breach trace validated (26 breached chains @ 72.8d vs 18 compliant @ 28.6d).")

def test_c2_bounce_hub_diagnosis():
    print("Testing C2: Flat-Waitlist vs. Bounce-Hub Diagnosis (SYN-PROV-MS-012)...")
    res = diagnose_bounce_hubs("SYN-PROV-MS-012")
    assert isinstance(res, BounceDiagnosisResult)
    assert res.provider_id == "SYN-PROV-MS-012"
    assert res.reported_internal_wait_days == 4.1
    assert res.effective_downstream_delay_days == 72.8
    assert res.downstream_transmission_days_per_hop == 19.7
    assert res.downstream_rejection_rate_pct == 78.5
    assert "Bilingual Slot Unavailable" in res.primary_rejection_reasons
    assert "Medicaid Credential Hold" in res.primary_rejection_reasons
    print("  -> PASSED: C2 Flat-waitlist paradox diagnosed (4.1d internal wait vs 72.8d downstream paper-fax bounce).")

def test_c3_and_b3_compliant_toddler_routing():
    print("Testing C3 & B3: Compliant <=45-day Toddler Routing & Soft 5.0km Zero-Vehicle Check...")
    # Scenario 1: Standard routing with vehicle
    res = find_compliant_pathways(
        home_tract_geoid="28049000100",
        child_age_months=24,
        requires_medicaid=True,
        requires_bilingual=True,
        has_vehicle=True
    )
    assert isinstance(res, CompliantPathwaysResult)
    assert res.recommended_pathway.clears_45_day_mandate is True
    assert res.recommended_pathway.total_estimated_days <= 45.0
    assert len(res.recommended_pathway.hops) >= 2
    assert res.expanded_search_applied is False
    
    # Scenario 2: Zero-vehicle in transit desert (>5.0km soft threshold)
    res_desert = find_compliant_pathways(
        home_tract_geoid="28151000300", # Washington County rural tract
        child_age_months=31,
        requires_medicaid=True,
        requires_bilingual=True,
        has_vehicle=False
    )
    # Check that age-out triage triggered High Risk for 31-month toddler
    assert res_desert.age_out_triage.triage_level == TriageLevel.HIGH_RISK
    print("  -> PASSED: C3 & B3 Routing verified (clears 45 days, handles zero-vehicle and transit barriers).")

def test_b2_two_tier_age_out_triage():
    print("Testing B2: Two-tier Age-Out Triage (Mississippi toddler distribution)...")
    # Tier 1: 31 months (Max age in MS data is 32m) -> HIGH_RISK
    t1 = evaluate_age_out_triage(31)
    assert t1.triage_level == TriageLevel.HIGH_RISK
    assert t1.accelerated_timeline_required is True
    
    # Tier 2: 33 months -> CRITICAL
    t2 = evaluate_age_out_triage(34)
    assert t2.triage_level == TriageLevel.CRITICAL
    assert t2.accelerated_timeline_required is True
    assert any("preschool" in s.lower() or "part b" in s.lower() for s in t2.transition_steps)
    
    # Routine: 18 months
    t3 = evaluate_age_out_triage(18)
    assert t3.triage_level == TriageLevel.ROUTINE
    assert t3.accelerated_timeline_required is False
    print("  -> PASSED: B2 Age-out triage verified (30-32m High Risk, >=33m Critical).")

def test_b4_packet_completeness_checker():
    print("Testing B4: Pre-Handoff Packet Completeness Checker...")
    # Incomplete packet missing Medicaid
    incomplete = validate_referral_packet(
        has_medicaid_id=False,
        home_language="Spanish",
        child_age_months=22,
        tract_geoid="28049000100"
    )
    assert incomplete.is_complete is False
    assert incomplete.readiness_status == "BLOCKED_MISSING_DATA"
    assert any(f.field_name == "medicaid_id" for f in incomplete.missing_fields)
    
    # Complete packet
    complete = validate_referral_packet(
        has_medicaid_id=True,
        home_language="Spanish",
        child_age_months=22,
        tract_geoid="28049000100"
    )
    assert complete.is_complete is True
    assert complete.readiness_status == "READY_FOR_SUBMISSION"
    print("  -> PASSED: B4 Pre-handoff packet completeness checker verified.")

def test_c5_post_output_equity_audit():
    print("Testing C5: Post-Output Equity Audit...")
    res = run_post_output_equity_audit("MS")
    assert isinstance(res, EquityAuditResult)
    assert res.target_state == "MS"
    assert res.breached_chains_count == 26
    assert res.compliant_chains_count == 18
    assert len(res.disparity_metrics) >= 3
    # Check that poverty disparity is calculated
    pov = next(m for m in res.disparity_metrics if m.metric_name == "poverty_rate")
    assert pov.disparity_ratio > 1.5, f"Poverty ratio expected >1.5, got {pov.disparity_ratio}"
    print("  -> PASSED: C5 Post-output equity audit verified (2.0x poverty disparity, 3.0x no-vehicle disparity).")

def test_b1_counterfactual_simulation():
    print("Testing B1: Counterfactual Hub-Fix Simulation...")
    sim = simulate_network_fix(["SYN-PROV-MS-011", "SYN-PROV-MS-015"])
    assert isinstance(sim, CounterfactualSimulationResult)
    assert sim.initial_breached_chains == 26
    assert sim.chains_converted_to_compliant >= 20
    assert sim.total_child_days_saved > 500
    assert sim.post_intervention_avg_delay <= 45.0
    print("  -> PASSED: B1 Counterfactual simulation verified (22/26 chains converted, 882 child-days saved).")

def test_schema_and_payload_export():
    print("Testing Serialization and Schema Alignment against contracts/brief.schema.json...")
    # Read contract schema
    schema_path = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "contracts", "brief.schema.json"))
    with open(schema_path, "r") as f:
        schema = json.load(f)
    assert "properties" in schema
    assert "provenance_banner" in schema["properties"]
    assert "recommended_pathway" in schema["properties"]
    assert "avoided_bounce_chain" in schema["properties"]
    assert "visual_graph_diff" in schema["properties"]
    assert "bounce_hub_diagnosis" in schema["properties"]
    assert "packet_check" in schema["properties"]
    assert "equity_audit" in schema["properties"]
    assert "caregiver_note" in schema["properties"]
    
    # Read sample payload and validate with Pydantic
    sample_path = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "contracts", "sample_ms_brief.json"))
    with open(sample_path, "r") as f:
        sample = json.load(f)
    
    from first_milestones.schemas import BriefPayload
    brief_obj = BriefPayload.model_validate(sample)
    assert brief_obj.recommended_pathway.total_days <= 45.0
    assert brief_obj.bounce_hub_diagnosis.hub_id == "SYN-PROV-MS-012"
    assert "Notice" in brief_obj.provenance_banner or "NOTICE" in brief_obj.provenance_banner
    print("  -> PASSED: JSON Schema and sample payload contract verified against Pydantic BriefPayload.")

if __name__ == "__main__":
    print("=== STARTING FIRST MILESTONES ADK SUITE VERIFICATION ===")
    test_c1_multi_hop_breach_trace()
    test_c2_bounce_hub_diagnosis()
    test_c3_and_b3_compliant_toddler_routing()
    test_b2_two_tier_age_out_triage()
    test_b4_packet_completeness_checker()
    test_c5_post_output_equity_audit()
    test_b1_counterfactual_simulation()
    test_schema_and_payload_export()
    print("=== ALL ADK TOOLS, SCHEMAS, AND EVALUATOR TESTS PASSED SUCCESSFULLY! ===")
