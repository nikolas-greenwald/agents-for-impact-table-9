export interface IntakePayload {
  state_code: string;
  referral_date: string;
  child_age_months: number;
  concern_domain: string;
  home_address: string;
  home_tract_geoid: string;
  income_fpl_band: string;
  has_vehicle: boolean;
  public_transit_ok: boolean;
  tele_eval_ok: boolean;
  requires_bilingual: boolean;
  requires_medicaid: boolean;
  part_c_only: boolean;
  source_provider_id: string;
  transmission_channel: 'ehr_electronic_portal' | 'paper_fax' | 'phone_voicemail';
}

export interface GraphHop {
  hop: number;
  source_id: string;
  source_label: string;
  target_id: string;
  target_label: string;
  channel: string;
  wait_days: number;
  reason: string;
  is_bounce?: boolean;
  distance_km?: number;
  target_lat?: number;
  target_lon?: number;
}

export interface PathwaySummary {
  id: string;
  rank_label: string;
  title: string;
  score: number;
  nodes: string[];
  edges: GraphHop[];
  total_days: number;
  margin_days: number;
  aging_out_critical: boolean;
  days_until_age_out: number;
  distance_km: number;
  transport_status: 'WITHIN_5KM_RADIUS' | 'TRANSPORT_BARRIER_EXPANDED_SEARCH' | 'VEHICLE_AVAILABLE';
  mitigation_recommendation?: string;
}

export interface AvoidedBounceChain {
  case_chain_id: string;
  nodes: string[];
  edges: GraphHop[];
  total_days: number;
  bounce_reason: string;
}

export interface VisualGraphDiff {
  breached_path: {
    color: 'red';
    label: string;
    total_days: number;
    hops: GraphHop[];
  };
  compliant_path: {
    color: 'green';
    label: string;
    total_days: number;
    hops: GraphHop[];
  };
}

export interface BounceHubDiagnosis {
  hub_id: string;
  flat_internal_wait_days: number;
  breached_chains_touched: number;
  fax_outbound_pct: number;
  summary: string;
  counterfactual?: {
    intervention: string;
    cases_brought_under_45d: number;
    total_breached_chains: number;
    total_child_days_saved: number;
  };
}

export interface PacketCheck {
  medicaid_verified: boolean;
  bilingual_matched: boolean;
  age_months: number;
  channel_safe: boolean;
  warnings: string[];
}

export interface EquityAudit {
  tract_geoid: string;
  county_name: string;
  poverty_rate: number;
  no_vehicle_rate: number;
  regional_timely_ifsp_pct: number;
  nsch_statewide_screening_pct: number;
  audit_summary: string;
}

export interface CaregiverNote {
  en: string;
  es: string;
  synthetic_disclosure: string;
}

export interface StructuredBrief {
  recommended_pathway: PathwaySummary;
  alternative_pathways: PathwaySummary[];
  avoided_bounce_chain: AvoidedBounceChain;
  visual_graph_diff: VisualGraphDiff;
  bounce_hub_diagnosis: BounceHubDiagnosis;
  packet_check: PacketCheck;
  equity_audit: EquityAudit;
  caregiver_note: CaregiverNote;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  markdown: string;
  timestamp: string;
}

export interface ChatResponse {
  assistant_markdown: string;
  structured_brief: StructuredBrief;
  source: 'live_adk' | 'mock_fallback';
}
