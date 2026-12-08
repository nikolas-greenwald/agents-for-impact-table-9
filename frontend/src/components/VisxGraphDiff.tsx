'use client';

import React, { useMemo, useState } from 'react';
import { Graph } from '@visx/network';
import { ParentSize } from '@visx/responsive';
import { VisualGraphDiff } from '@/lib/types';

interface VisxNode {
  id: string;
  x: number;
  y: number;
  label: string;
  sub: string;
  kind: 'breached' | 'bounce' | 'compliant' | 'fixed';
}

interface VisxLink {
  source: VisxNode;
  target: VisxNode;
  waitDays: number;
  channel: string;
  kind: 'breached' | 'compliant' | 'fixed';
}

function GraphCanvas({
  width,
  height,
  diff,
  simulateFix,
}: {
  width: number;
  height: number;
  diff: VisualGraphDiff;
  simulateFix: boolean;
}) {
  const [hovered, setHovered] = useState<string | null>(null);
  const padX = 82;
  const usableW = Math.max(420, width - padX * 2);

  const { nodes, links } = useMemo(() => {
    const breachedHops = diff.breached_path.hops;
    const compliantHops = diff.compliant_path.hops;

    const bNodeNames = [
      breachedHops[0]?.source_id ?? 'MS-003',
      ...breachedHops.map((h) => h.target_id),
    ];
    const bNodes: VisxNode[] = bNodeNames.map((id, idx) => {
      const x = padX + (idx / Math.max(1, bNodeNames.length - 1)) * usableW;
      const isBounce = breachedHops[idx - 1]?.is_bounce;
      const roleLabels = ['Clinic', 'Intake', 'Eval Hub', 'Bounced', 'Therapy'];
      return {
        id: `b-${id}`,
        x,
        y: 92,
        label: roleLabels[idx] ?? `Step ${idx}`,
        sub: String(id ?? '').replace('SYN-PROV-', ''),
        kind: simulateFix ? 'fixed' : isBounce ? 'bounce' : 'breached',
      };
    });

    const cNodeNames = [
      compliantHops[0]?.source_id ?? 'MS-003',
      ...compliantHops.map((h) => h.target_id),
    ];
    const cNodes: VisxNode[] = cNodeNames.map((id, idx) => {
      const x = padX + (idx / Math.max(1, cNodeNames.length - 1)) * usableW;
      const roleLabels = ['Clinic', 'EHR Intake', 'Bilingual Eval', 'Therapy'];
      return {
        id: `c-${id}-${idx}`,
        x,
        y: 218,
        label: roleLabels[idx] ?? `Step ${idx}`,
        sub: String(id ?? '').replace('SYN-PROV-', ''),
        kind: 'compliant',
      };
    });

    const bLinks: VisxLink[] = breachedHops.map((h, i) => ({
      source: bNodes[i],
      target: bNodes[i + 1],
      waitDays: simulateFix && h.channel === 'paper_fax' ? 13 : h.wait_days,
      channel: simulateFix ? 'ehr_portal' : h.channel,
      kind: simulateFix ? 'fixed' : 'breached',
    }));

    const cLinks: VisxLink[] = compliantHops.map((h, i) => ({
      source: cNodes[i],
      target: cNodes[i + 1],
      waitDays: h.wait_days,
      channel: h.channel,
      kind: 'compliant',
    }));

    return {
      nodes: [...bNodes, ...cNodes],
      links: [...bLinks, ...cLinks],
    };
  }, [diff, usableW, simulateFix]);

  const graph = useMemo(() => ({ nodes, links }), [nodes, links]);

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-600 px-1">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-4 h-0.5 border-t-2 border-dashed border-red-500 inline-block" /> Paper Fax (Slow)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-full bg-red-600 inline-block" /> Re-Referral Bounce
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-4 h-0.5 bg-emerald-500 inline-block" /> Electronic Portal (Fast)
        </span>
      </div>
      <svg width={width} height={height} className="rounded-xl bg-slate-950 border border-slate-800">
        <text x={18} y={32} fill={simulateFix ? '#34d399' : '#f87171'} fontSize={12.5} fontWeight={700}>
          {simulateFix
            ? 'Simulated Fix: Paper Fax Upgraded to Electronic Portal (<=45 Days)'
            : `Old Broken Path: 4 Hops · ${diff.breached_path.total_days} Days (Misses 45-Day Limit)`}
        </text>
        <text x={18} y={162} fill="#34d399" fontSize={12.5} fontWeight={700}>
          {`New Recommended Path: 3 Hops · ${diff.compliant_path.total_days} Days (Meets 45-Day Limit)`}
        </text>

        <Graph<VisxLink, VisxNode>
          graph={graph}
          linkComponent={({ link }) => {
            const stroke =
              link.kind === 'breached' ? '#f87171' : link.kind === 'fixed' ? '#38bdf8' : '#34d399';
            const midX = (link.source.x + link.target.x) / 2;
            const midY = (link.source.y + link.target.y) / 2;
            return (
              <g>
                <line
                  x1={link.source.x}
                  y1={link.source.y}
                  x2={link.target.x}
                  y2={link.target.y}
                  stroke={stroke}
                  strokeWidth={2.5}
                  strokeDasharray={link.channel === 'paper_fax' ? '5,4' : undefined}
                  opacity={0.85}
                />
                <rect x={midX - 30} y={midY - 10} width={60} height={18} rx={4} fill="#0f172a" />
                <text x={midX} y={midY + 3} textAnchor="middle" fill={stroke} fontSize={10} fontWeight={700}>
                  {`${link.waitDays}d ${link.channel === 'paper_fax' ? 'Fax' : 'EHR'}`}
                </text>
              </g>
            );
          }}
          nodeComponent={({ node }) => {
            const fill =
              node.kind === 'bounce'
                ? '#7f1d1d'
                : node.kind === 'breached'
                ? '#1e293b'
                : node.kind === 'fixed'
                ? '#0c4a6e'
                : '#064e3b';
            const stroke =
              node.kind === 'bounce'
                ? '#f87171'
                : node.kind === 'breached'
                ? '#fbbf24'
                : node.kind === 'fixed'
                ? '#38bdf8'
                : '#34d399';
            const isHot = hovered === node.id;
            return (
              <g
                onMouseEnter={() => setHovered(node.id)}
                onMouseLeave={() => setHovered(null)}
                style={{ cursor: 'pointer' }}
              >
                <circle r={isHot ? 29 : 26} fill={fill} stroke={stroke} strokeWidth={2.4} />
                <text y={-2} textAnchor="middle" fill="#f8fafc" fontSize={11} fontWeight={700}>
                  {node.label}
                </text>
                <text y={12} textAnchor="middle" fill={stroke} fontSize={9.5} fontWeight={600}>
                  {node.sub}
                </text>
              </g>
            );
          }}
        />
      </svg>
    </div>
  );
}

export default function VisxGraphDiff({
  diff,
  simulateFix,
}: {
  diff: VisualGraphDiff;
  simulateFix: boolean;
}) {
  return (
    <div className="w-full h-[310px]">
      <ParentSize>
        {({ width }) =>
          width > 0 ? <GraphCanvas width={width} height={280} diff={diff} simulateFix={simulateFix} /> : null
        }
      </ParentSize>
    </div>
  );
}
