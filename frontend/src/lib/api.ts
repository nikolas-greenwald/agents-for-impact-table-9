import { ChatResponse, IntakePayload, StructuredBrief } from './types';

export const MS_TRACTS = [
  { geoid: '28083950200', county: 'Leflore County', poverty: 0.577, noVehicle: 0.165, lat: 33.516, lon: -90.179, defaultAddress: '400 W Park Ave, Greenwood, MS 38930' },
  { geoid: '28027950700', county: 'Coahoma County', poverty: 0.578, noVehicle: 0.203, lat: 34.201, lon: -90.571, defaultAddress: '215 Yazoo Ave, Clarksdale, MS 38614' },
  { geoid: '28151000400', county: 'Washington County', poverty: 0.567, noVehicle: 0.363, lat: 33.410, lon: -91.061, defaultAddress: '340 Main St, Greenville, MS 38701' },
  { geoid: '28083950800', county: 'Leflore County', poverty: 0.494, noVehicle: 0.281, lat: 33.529, lon: -90.195, defaultAddress: '110 Howard St, Greenwood, MS 38930' },
  { geoid: '28011950100', county: 'Bolivar County', poverty: 0.468, noVehicle: 0.172, lat: 33.744, lon: -90.725, defaultAddress: '200 S Court St, Cleveland, MS 38732' },
  { geoid: '28049003500', county: 'Hinds County', poverty: 0.463, noVehicle: 0.166, lat: 32.299, lon: -90.185, defaultAddress: '219 S President St, Jackson, MS 39201' },
];

export function buildGoogleMapsTransitUrl(tractGeoid: string, homeAddress?: string): string {
  const tract = MS_TRACTS.find((t) => t.geoid === tractGeoid) ?? MS_TRACTS[0];
  const destLat = tract.county.includes('Hinds') ? 32.318 : tract.lat - 0.031;
  const destLon = tract.county.includes('Hinds') ? -90.175 : tract.lon - 0.013;
  const origin = homeAddress && homeAddress.trim().length > 0
    ? encodeURIComponent(homeAddress.trim())
    : `${tract.lat},${tract.lon}`;
  return `https://www.google.com/maps/dir/?api=1&origin=${origin}&destination=${destLat},${destLon}&travelmode=transit`;
}

export function buildMockBrief(intake: IntakePayload, simulateFix = false): StructuredBrief {
  const tractInfo = MS_TRACTS.find((t) => t.geoid === intake.home_tract_geoid) ?? MS_TRACTS[0];
  const agingOutCritical = intake.child_age_months >= 33;
  const daysUntilAgeOut = Math.max(0, (36 - intake.child_age_months) * 30);

  // Soft 5.0 km zero-vehicle rule (B3)
  const distanceKm = intake.home_tract_geoid === '28151000400' ? 7.4 : 4.2;
  const expandedSearch = !intake.has_vehicle && distanceKm > 5.0;

  const recommendedEdges = [
    {
      hop: 1,
      source_id: intake.source_provider_id === 'DIRECT' ? 'FAMILY-INTAKE' : intake.source_provider_id,
      source_label: intake.source_provider_id === 'DIRECT' ? 'Direct Intake' : `${intake.source_provider_id} Clinic [Synthetic]`,
      target_id: 'SYN-PROV-MS-004',
      target_label: 'Delta Electronic Intake Desk (SYN-PROV-MS-004) [Synthetic]',
      channel: 'ehr_electronic_portal',
      wait_days: 6,
      reason: 'Initial Developmental Screen Referral',
    },
    {
      hop: 2,
      source_id: 'SYN-PROV-MS-004',
      source_label: 'Delta Electronic Intake Desk (SYN-PROV-MS-004) [Synthetic]',
      target_id: 'SYN-PROV-MS-018',
      target_label: 'Delta Bilingual Evaluation Hub (SYN-PROV-MS-018) [Synthetic]',
      channel: 'ehr_electronic_portal',
      wait_days: 11,
      reason: 'Multidisciplinary Evaluation Assignment',
    },
    {
      hop: 3,
      source_id: 'SYN-PROV-MS-018',
      source_label: 'Delta Bilingual Evaluation Hub (SYN-PROV-MS-018) [Synthetic]',
      target_id: 'SYN-PROV-MS-027',
      target_label: 'Delta Speech & Autism Therapy (SYN-PROV-MS-027) [Synthetic]',
      channel: 'ehr_electronic_portal',
      wait_days: 9,
      reason: 'Post-Evaluation IFSP Therapy Authorization',
    },
  ];

  const avoidedEdges = [
    {
      hop: 1,
      source_id: 'SYN-PROV-MS-003',
      source_label: 'SYN-PROV-MS-003 Clinic [Synthetic]',
      target_id: 'SYN-PROV-MS-011',
      target_label: 'SYN-PROV-MS-011 Fax Intake [Synthetic]',
      channel: 'paper_fax',
      wait_days: 14,
      reason: 'Initial Developmental Screen Referral',
    },
    {
      hop: 2,
      source_id: 'SYN-PROV-MS-011',
      source_label: 'SYN-PROV-MS-011 Fax Intake [Synthetic]',
      target_id: 'SYN-PROV-MS-015',
      target_label: 'SYN-PROV-MS-015 Eval Hub [Synthetic]',
      channel: 'paper_fax',
      wait_days: 23,
      reason: 'Initial Evaluation Routing',
    },
    {
      hop: 3,
      source_id: 'SYN-PROV-MS-015',
      source_label: 'SYN-PROV-MS-015 Eval Hub [Synthetic]',
      target_id: 'SYN-PROV-MS-019',
      target_label: 'SYN-PROV-MS-019 Secondary Eval [Synthetic]',
      channel: 'paper_fax',
      wait_days: 22,
      reason: 'Re-Referral Bounce: Evaluator Waitlist Saturation / Bilingual Slot Unavailable',
      is_bounce: true,
    },
    {
      hop: 4,
      source_id: 'SYN-PROV-MS-019',
      source_label: 'SYN-PROV-MS-019 Secondary Eval [Synthetic]',
      target_id: 'SYN-PROV-MS-028',
      target_label: 'SYN-PROV-MS-028 Therapy Vendor [Synthetic]',
      channel: 'ehr_electronic_portal',
      wait_days: 14,
      reason: 'Secondary Evaluation to Active Therapy Vendor',
    },
  ];

  const recommended = {
    id: 'r1',
    rank_label: '#1 Recommended',
    title: '3-Hop Direct Electronic Route',
    score: 96,
    nodes: ['SYN-PROV-MS-003', 'SYN-PROV-MS-004', 'SYN-PROV-MS-018', 'SYN-PROV-MS-027'],
    edges: recommendedEdges,
    total_days: 26,
    margin_days: 19,
    aging_out_critical: agingOutCritical,
    days_until_age_out: daysUntilAgeOut,
    distance_km: distanceKm,
    transport_status: !intake.has_vehicle
      ? expandedSearch
        ? ('TRANSPORT_BARRIER_EXPANDED_SEARCH' as const)
        : ('WITHIN_5KM_RADIUS' as const)
      : ('VEHICLE_AVAILABLE' as const),
    mitigation_recommendation: !intake.has_vehicle
      ? !intake.public_transit_ok
        ? `Caregiver has no private car and prefers not to use public transit (${distanceKm} km to hub). Prioritize Tele-Evaluation or Medicaid NEMT ride support.`
        : expandedSearch
        ? `Nearest compliant bilingual hub is ${distanceKm} km away (> 5.0 km soft zero-vehicle threshold). Check Google Maps transit or pair with Tele-Evaluation / NEMT.`
        : 'Within 5.0 km soft zero-vehicle radius. Public transit or Tele-Evaluation available.'
      : 'Private vehicle available.',
  };

  const altFastTrack = {
    id: 'r2',
    rank_label: '#2 Fast-Track',
    title: '2-Hop Direct IFSP Route',
    score: 91,
    nodes: ['SYN-PROV-MS-003', 'SYN-PROV-MS-005', 'SYN-PROV-MS-026'],
    edges: [
      {
        hop: 1,
        source_id: 'SYN-PROV-MS-003',
        source_label: 'SYN-PROV-MS-003 Clinic [Synthetic]',
        target_id: 'SYN-PROV-MS-005',
        target_label: 'SYN-PROV-MS-005 Fast-Track [Synthetic]',
        channel: 'ehr_electronic_portal',
        wait_days: 7,
        reason: 'Initial Developmental Screen Referral',
      },
      {
        hop: 2,
        source_id: 'SYN-PROV-MS-005',
        source_label: 'SYN-PROV-MS-005 Fast-Track [Synthetic]',
        target_id: 'SYN-PROV-MS-026',
        target_label: 'SYN-PROV-MS-026 Therapy [Synthetic]',
        channel: 'ehr_electronic_portal',
        wait_days: 14,
        reason: 'Direct Fast-Track IFSP Therapy Placement',
      },
    ],
    total_days: 21,
    margin_days: 24,
    aging_out_critical: agingOutCritical,
    days_until_age_out: daysUntilAgeOut,
    distance_km: 8.6,
    transport_status: !intake.has_vehicle
      ? ('TRANSPORT_BARRIER_EXPANDED_SEARCH' as const)
      : ('VEHICLE_AVAILABLE' as const),
    mitigation_recommendation: '8.6 km from tract — pair with tele-evaluation if caregiver lacks transit.',
  };

  const warnings: string[] = [];
  if (intake.transmission_channel === 'paper_fax') {
    warnings.push('paper_fax selected: historically triggers 100% of 4-hop breaches in MS (72.8d avg). Overridden to ehr_electronic_portal.');
  }
  if (agingOutCritical) {
    warnings.push(`AGING_OUT_CRITICAL: Child is ${intake.child_age_months}m (${daysUntilAgeOut} days before 36m Part C exit).`);
  }

  return {
    recommended_pathway: recommended,
    alternative_pathways: [altFastTrack],
    avoided_bounce_chain: {
      case_chain_id: 'CHAIN-MS-003',
      nodes: ['SYN-PROV-MS-003', 'SYN-PROV-MS-011', 'SYN-PROV-MS-015', 'SYN-PROV-MS-019', 'SYN-PROV-MS-028'],
      edges: avoidedEdges,
      total_days: 73,
      bounce_reason: 'paper_fax blind routing -> Hop-3 Evaluator Waitlist Saturation / Bilingual Slot Unavailable',
    },
    visual_graph_diff: {
      breached_path: {
        color: 'red',
        label: 'Avoided 4-Hop Fax Bounce (CHAIN-MS-003)',
        total_days: 73,
        hops: avoidedEdges,
      },
      compliant_path: {
        color: 'green',
        label: 'Recommended 3-Hop EHR Route',
        total_days: 26,
        hops: recommendedEdges,
      },
    },
    bounce_hub_diagnosis: {
      hub_id: 'SYN-PROV-MS-012 / SYN-PROV-MS-015',
      flat_internal_wait_days: 5,
      breached_chains_touched: 7,
      fax_outbound_pct: 100,
      summary:
        'SYN-PROV-MS-011 and SYN-PROV-MS-012 have 0 bounces themselves, so flat waitlists miss them—yet 100% of their outbound edges in breached MS chains use paper_fax (~21.1–21.7d), triggering Hop-3 bilingual/capacity bounces.',
      counterfactual: simulateFix
        ? {
            intervention: 'Upgrade SYN-PROV-MS-011 & MS-015 from paper_fax to ehr_electronic_portal + bilingual pre-check',
            cases_brought_under_45d: 18,
            total_breached_chains: 26,
            total_child_days_saved: 612,
          }
        : undefined,
    },
    packet_check: {
      medicaid_verified: intake.requires_medicaid,
      bilingual_matched: intake.requires_bilingual,
      age_months: intake.child_age_months,
      channel_safe: intake.transmission_channel !== 'paper_fax',
      warnings,
    },
    equity_audit: {
      tract_geoid: tractInfo.geoid,
      county_name: tractInfo.county,
      poverty_rate: tractInfo.poverty,
      no_vehicle_rate: tractInfo.noVehicle,
      regional_timely_ifsp_pct: tractInfo.county.includes('Hinds') ? 65.8 : 52.5,
      nsch_statewide_screening_pct: 12.3,
      audit_summary: `Post-routing audit on ${tractInfo.geoid} (${tractInfo.county}): ${(tractInfo.poverty * 100).toFixed(1)}% poverty, ${(tractInfo.noVehicle * 100).toFixed(1)}% zero-vehicle households. Upper/Central Delta baseline is 52.5%–53.3% timely IFSP. (audit_* columns excluded from routing; limited_english_rate=0.0 ignored; NSCH 12.3% is Statewide-only.)`,
    },
    caregiver_note: {
      en: `Your child's ${intake.concern_domain} referral has been sent electronically. Your evaluation is expected within 17 days (26 days total to IFSP, inside the 45-day federal guarantee) with a Medicaid-enrolled${intake.requires_bilingual ? ', Spanish-bilingual' : ''} team.`,
      es: `La referencia para ${intake.concern_domain} de su hijo(a) se envió electrónicamente. Su evaluación será dentro de 17 días (26 días en total hasta el IFSP, dentro del plazo federal de 45 días) con un equipo que acepta Medicaid${intake.requires_bilingual ? ' y habla español' : ''}.`,
      synthetic_disclosure:
        'Note: All CareNode organizations (SYN-PROV-*) and referral logs are 100% [Synthetic]; ACS tract metrics are real US Census data and NSCH screening rates are Statewide-only.',
    },
  };
}

export async function checkBackendHealth(): Promise<boolean> {
  const base = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:8080';
  try {
    const res = await fetch(`${base}/api/health`, { signal: AbortSignal.timeout(8000) });
    return res.ok;
  } catch {
    return false;
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function adaptLiveBrief(raw: Record<string, any>, intake: IntakePayload, simulateFix: boolean): StructuredBrief {
  const base = buildMockBrief(intake, simulateFix);

  // If backend already returns full BriefPayload shape, normalize edge fields and merge safely
  if (raw.recommended_pathway && raw.visual_graph_diff) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const normEdgesList = (arr: any[]) =>
      (Array.isArray(arr) ? arr : []).map((e, idx) => ({
        hop: e.hop ?? e.hop_sequence ?? idx + 1,
        source_id: e.source_id ?? e.source_provider_id ?? '',
        source_label: e.source_label ?? e.source_provider_name ?? e.source_provider_id ?? '',
        target_id: e.target_id ?? e.target_provider_id ?? '',
        target_label:
          e.target_label ??
          (e.target_provider_name ? `${e.target_provider_name} (${e.target_provider_id})` : e.target_provider_id ?? ''),
        channel: e.channel ?? e.transmission_channel ?? 'ehr_electronic_portal',
        wait_days: Math.round(e.wait_days ?? e.handoff_wait_days ?? 0),
        reason: e.reason ?? e.handoff_reason ?? e.target_role ?? 'Direct EHR e-referral',
        is_bounce: Boolean(e.is_bounce ?? String(e.handoff_reason ?? '').toLowerCase().includes('bounce')),
        distance_km: e.distance_km != null ? Number(Number(e.distance_km).toFixed(1)) : undefined,
        target_lat: e.target_lat != null ? Number(e.target_lat) : undefined,
        target_lon: e.target_lon != null ? Number(e.target_lon) : undefined,
      }));
    const normEdges = normEdgesList(raw.recommended_pathway.edges);
    const normAvoidedEdges = normEdgesList(raw.avoided_bounce_chain?.edges);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const normDiffHops = (arr: any[]) =>
      (Array.isArray(arr) ? arr : []).map((h, idx) => ({
        hop: h.hop ?? idx + 1,
        source_id: h.source_id ?? h.from ?? 'MS-001',
        source_label: h.source_label ?? h.from ?? 'MS-001',
        target_id: h.target_id ?? h.to ?? `MS-01${idx + 2}`,
        target_label: h.target_label ?? h.to ?? `MS-01${idx + 2}`,
        channel: h.channel ?? 'ehr_electronic_portal',
        wait_days: Math.round(h.wait_days ?? h.days ?? 0),
        reason: h.reason ?? '',
        is_bounce: Boolean(h.is_bounce ?? h.bounce),
      }));
    return {
      ...base,
      ...raw,
      recommended_pathway: {
        ...base.recommended_pathway,
        ...raw.recommended_pathway,
        edges: normEdges.length > 0 ? normEdges : base.recommended_pathway.edges,
      },
      avoided_bounce_chain: {
        ...base.avoided_bounce_chain,
        ...raw.avoided_bounce_chain,
        edges: normAvoidedEdges.length > 0 ? normAvoidedEdges : base.avoided_bounce_chain.edges,
      },
      visual_graph_diff: {
        breached_path: {
          ...base.visual_graph_diff.breached_path,
          ...raw.visual_graph_diff.breached_path,
          hops: normDiffHops(raw.visual_graph_diff.breached_path?.hops),
        },
        compliant_path: {
          ...base.visual_graph_diff.compliant_path,
          ...raw.visual_graph_diff.compliant_path,
          hops: normDiffHops(raw.visual_graph_diff.compliant_path?.hops),
        },
      },
    };
  }

  // Adapt origin/adk server.py -> CompliantPathwaysResult
  const cp = raw.compliant_pathways;
  if (cp?.recommended_pathway?.hops) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const hops = cp.recommended_pathway.hops.map((h: any) => ({
      hop: h.hop_number,
      source_id: h.from_provider_id,
      source_label: h.from_provider_name,
      target_id: h.to_provider_id,
      target_label: `${h.to_provider_name} (${h.to_provider_id})`,
      channel: h.transmission_method,
      wait_days: Math.round(h.estimated_wait_days),
      reason: h.to_role,
      distance_km: h.distance_km != null ? Number(Number(h.distance_km).toFixed(1)) : undefined,
      target_lat: h.target_lat != null ? Number(h.target_lat) : undefined,
      target_lon: h.target_lon != null ? Number(h.target_lon) : undefined,
    }));
    const totalDays = Math.round(cp.recommended_pathway.total_estimated_days);
    const maxDist = Math.max(
      base.recommended_pathway.distance_km,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      ...cp.recommended_pathway.hops.map((h: any) => Number(h.distance_km || 0))
    );
    base.recommended_pathway = {
      ...base.recommended_pathway,
      edges: hops,
      total_days: totalDays,
      margin_days: 45 - totalDays,
      distance_km: Number(maxDist.toFixed(1)),
      aging_out_critical: Boolean(cp.age_out_triage?.triage_level === 'CRITICAL'),
      days_until_age_out: cp.age_out_triage?.days_to_36_months ?? base.recommended_pathway.days_until_age_out,
    };
    const evalName = hops[1]?.target_label || hops[0]?.target_label || 'the evaluation hub';
    if (cp.alternative_pathways?.[0]?.total_estimated_days) {
      base.alternative_pathways[0] = {
        ...base.alternative_pathways[0],
        title: cp.alternative_pathways[0].eval_hub_name || base.alternative_pathways[0].title,
        total_days: Math.round(cp.alternative_pathways[0].total_estimated_days),
        margin_days: 45 - Math.round(cp.alternative_pathways[0].total_estimated_days),
      };
    }
    base.caregiver_note = {
      ...base.caregiver_note,
      en: `Your child's ${intake.concern_domain} referral has been sent electronically to ${evalName}. Total estimated timeline is ${totalDays} days with a Medicaid-enrolled${intake.requires_bilingual ? ', Spanish-bilingual' : ''} team.`,
      es: `La referencia para ${intake.concern_domain} de su hijo(a) se envió electrónicamente a ${evalName}. El plazo total estimado es de ${totalDays} días con un equipo que acepta Medicaid${intake.requires_bilingual ? ' y habla español' : ''}.`,
    };
    base.visual_graph_diff.compliant_path = {
      color: 'green',
      label: 'Recommended Live ADK Route',
      total_days: totalDays,
      hops,
    };
  }

  // Adapt CounterfactualSimulationResult
  const cf = raw.counterfactual_simulation;
  if (cf) {
    base.bounce_hub_diagnosis.counterfactual = {
      intervention: cf.intervention_type || 'Upgrade paper_fax -> EHR',
      cases_brought_under_45d: cf.chains_converted_to_compliant ?? 18,
      total_breached_chains: cf.initial_breached_chains ?? 26,
      total_child_days_saved: Math.round(cf.total_child_days_saved ?? 612),
    };
  }

  // Adapt BounceDiagnosisResult
  const bd = raw.bounce_diagnosis;
  if (bd) {
    base.bounce_hub_diagnosis.hub_id = bd.provider_id || base.bounce_hub_diagnosis.hub_id;
    base.bounce_hub_diagnosis.flat_internal_wait_days = bd.reported_internal_wait_days ?? 5;
    base.bounce_hub_diagnosis.summary = bd.paradox_explanation || base.bounce_hub_diagnosis.summary;
  }

  // Adapt EquityAuditResult
  const ea = raw.equity_audit;
  if (ea?.key_equity_finding) {
    base.equity_audit.audit_summary = ea.key_equity_finding;
  }

  return base;
}

export async function sendChatToAgent(
  sessionId: string,
  message: string,
  intake: IntakePayload,
  simulateFix = false
): Promise<ChatResponse> {
  const base = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:8080';
  try {
    const res = await fetch(`${base}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        session_id: sessionId,
        user_id: 'ms-coordinator',
        message,
        tract_geoid: intake.home_tract_geoid,
        child_age_months: intake.child_age_months,
        requires_medicaid: intake.requires_medicaid,
        requires_bilingual: intake.requires_bilingual,
        has_vehicle: intake.has_vehicle,
      }),
      signal: AbortSignal.timeout(15000),
    });
    if (res.ok) {
      const data = await res.json();
      if (data?.assistant_markdown) {
        return {
          assistant_markdown: data.assistant_markdown,
          structured_brief: adaptLiveBrief(data.structured_brief || {}, intake, simulateFix),
          source: 'live_adk',
        };
      }
    }
  } catch {
    // Fall back to local MS mock contract when agent/server.py is not yet running
  }

  const brief = buildMockBrief(intake, simulateFix);
  const lower = message.toLowerCase();
  let markdown = `Analyzed **Mississippi (MS)** \`ReferralGraph\` (\`-{2,4}->\` correlated on \`case_chain_id\`) for tract \`${intake.home_tract_geoid}\`.\n\n- **Recommended Route:** **${brief.recommended_pathway.total_days} days** (${brief.recommended_pathway.margin_days}d buffer under the 45-day IDEA Part C clock), \`${brief.recommended_pathway.distance_km} km\`.\n- **Avoided Bounce:** \`${brief.avoided_bounce_chain.case_chain_id}\` (**${brief.avoided_bounce_chain.total_days} days** via \`paper_fax\`).`;

  if (lower.includes('simulate') || lower.includes('fix')) {
    const cf = buildMockBrief(intake, true).bounce_hub_diagnosis.counterfactual;
    markdown = `**Counterfactual Simulation (B1):** Upgrading \`SYN-PROV-MS-011\` & \`SYN-PROV-MS-015\` from \`paper_fax\` (19.7d/hop) to \`ehr_electronic_portal\` (13.3d/hop) with bilingual pre-checks brings **${cf?.cases_brought_under_45d} of ${cf?.total_breached_chains} breached MS chains** under 45 days, saving **${cf?.total_child_days_saved} child-days**.`;
  } else if (lower.includes('equity')) {
    markdown = `**Post-Output Equity Audit (C5):** ${brief.equity_audit.audit_summary}`;
  } else if (lower.includes('caregiver') || lower.includes('note')) {
    markdown = `**Caregiver Action Note (C6):**\n- **EN:** ${brief.caregiver_note.en}\n- **ES:** ${brief.caregiver_note.es}\n\n_${brief.caregiver_note.synthetic_disclosure}_`;
  }

  return {
    assistant_markdown: markdown,
    structured_brief: brief,
    source: 'mock_fallback',
  };
}
