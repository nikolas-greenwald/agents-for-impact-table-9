'use client';

import React, { useMemo } from 'react';
import { Graph } from '@visx/network';
import { ParentSize } from '@visx/responsive';
import { PathwaySummary } from '@/lib/types';

interface SpatialNode {
  id: string;
  x: number;
  y: number;
  label: string;
  sub: string;
  kind: 'home' | 'clinic' | 'eval' | 'therapy';
}

interface SpatialLink {
  source: SpatialNode;
  target: SpatialNode;
  tag: string;
}

function SpatialCanvas({
  width,
  height,
  tractGeoid,
  countyName,
  pathway,
}: {
  width: number;
  height: number;
  tractGeoid: string;
  countyName: string;
  pathway: PathwaySummary;
}) {
  const { nodes, links, radiusPx } = useMemo(() => {
    const startX = 95;
    const endX = Math.max(360, width - 95);
    const span = endX - startX;

    const home: SpatialNode = {
      id: 'home',
      x: startX,
      y: height * 0.56,
      label: 'Home Tract',
      sub: `${tractGeoid.slice(-5)} (${countyName.replace(' County', '')})`,
      kind: 'home',
    };

    const clinic: SpatialNode = {
      id: 'clinic',
      x: startX + span * 0.24,
      y: height * 0.34,
      label: '1. Clinic',
      sub: pathway.edges[0]?.source_id.replace('SYN-PROV-', '') ?? 'MS-003',
      kind: 'clinic',
    };

    const intake: SpatialNode = {
      id: 'intake',
      x: startX + span * 0.50,
      y: height * 0.64,
      label: '2. Intake',
      sub: pathway.edges[0]?.target_id.replace('SYN-PROV-', '') ?? 'MS-004',
      kind: 'clinic',
    };

    const evalHub: SpatialNode = {
      id: 'eval',
      x: startX + span * 0.75,
      y: height * 0.36,
      label: '3. Eval Hub',
      sub: `${pathway.distance_km} km`,
      kind: 'eval',
    };

    const therapy: SpatialNode = {
      id: 'therapy',
      x: endX,
      y: height * 0.58,
      label: '4. Therapy',
      sub: pathway.edges[pathway.edges.length - 1]?.target_id.replace('SYN-PROV-', '') ?? 'MS-027',
      kind: 'therapy',
    };

    const allNodes = [home, clinic, intake, evalHub, therapy];
    const allLinks: SpatialLink[] = [
      { source: home, target: clinic, tag: '1.8 km' },
      { source: clinic, target: intake, tag: `${pathway.edges[0]?.wait_days ?? 6}d EHR` },
      { source: intake, target: evalHub, tag: `${pathway.edges[1]?.wait_days ?? 11}d EHR` },
      { source: evalHub, target: therapy, tag: `${pathway.edges[2]?.wait_days ?? 9}d EHR` },
    ];

    return {
      nodes: allNodes,
      links: allLinks,
      radiusPx: Math.min(115, Math.max(72, span * 0.2)),
    };
  }, [width, height, tractGeoid, countyName, pathway]);

  const graph = useMemo(() => ({ nodes, links }), [nodes, links]);
  const homeNode = nodes[0];

  return (
    <svg width={width} height={height} className="rounded-xl bg-slate-950 border border-slate-800">
      {/* Subtle coordinate grid */}
      <defs>
        <pattern id="grid" width="32" height="32" patternUnits="userSpaceOnUse">
          <path d="M 32 0 L 0 0 0 32" fill="none" stroke="#1e293b" strokeWidth="1" />
        </pattern>
      </defs>
      <rect width={width} height={height} fill="url(#grid)" />

      {/* 5.0 km Zero-Vehicle Soft Radius around Home Tract */}
      <circle
        cx={homeNode.x}
        cy={homeNode.y}
        r={radiusPx}
        fill="rgba(56, 189, 248, 0.08)"
        stroke="#38bdf8"
        strokeWidth={1.5}
        strokeDasharray="5,4"
      />
      <text x={homeNode.x} y={homeNode.y - radiusPx - 6} textAnchor="middle" fill="#38bdf8" fontSize={10} fontWeight={600}>
        5.0 km Zero-Car Soft Radius
      </text>

      <Graph<SpatialLink, SpatialNode>
        graph={graph}
        linkComponent={({ link }) => {
          const midX = (link.source.x + link.target.x) / 2;
          const midY = (link.source.y + link.target.y) / 2;
          return (
            <g>
              <line
                x1={link.source.x}
                y1={link.source.y}
                x2={link.target.x}
                y2={link.target.y}
                stroke="#34d399"
                strokeWidth={2.5}
                opacity={0.9}
              />
              <rect x={midX - 24} y={midY - 9} width={48} height={16} rx={4} fill="#0f172a" />
              <text x={midX} y={midY + 3} textAnchor="middle" fill="#34d399" fontSize={9.5} fontWeight={700}>
                {link.tag}
              </text>
            </g>
          );
        }}
        nodeComponent={({ node }) => {
          const fill =
            node.kind === 'home'
              ? '#1d4ed8'
              : node.kind === 'eval'
              ? '#047857'
              : '#0f172a';
          const stroke =
            node.kind === 'home' ? '#60a5fa' : '#34d399';
          return (
            <g>
              <circle r={24} fill={fill} stroke={stroke} strokeWidth={2.4} />
              <text y={-2} textAnchor="middle" fill="#f8fafc" fontSize={10} fontWeight={700}>
                {node.label}
              </text>
              <text y={11} textAnchor="middle" fill={stroke} fontSize={9} fontWeight={600}>
                {node.sub}
              </text>
            </g>
          );
        }}
      />
    </svg>
  );
}

export default function VisxSpatialRouteMap({
  tractGeoid,
  countyName,
  pathway,
}: {
  tractGeoid: string;
  countyName: string;
  pathway: PathwaySummary;
}) {
  return (
    <div className="w-full h-[250px]">
      <ParentSize>
        {({ width }) =>
          width > 0 ? (
            <SpatialCanvas
              width={width}
              height={250}
              tractGeoid={tractGeoid}
              countyName={countyName}
              pathway={pathway}
            />
          ) : null
        }
      </ParentSize>
    </div>
  );
}
