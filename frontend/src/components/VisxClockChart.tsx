'use client';

import React from 'react';
import { Group } from '@visx/group';
import { Bar, Line } from '@visx/shape';
import { scaleBand, scaleLinear } from '@visx/scale';
import { AxisBottom, AxisLeft } from '@visx/axis';
import { ParentSize } from '@visx/responsive';

interface ClockDatum {
  label: string;
  days: number;
  color: string;
}

function ClockChartInner({ width, data }: { width: number; data: ClockDatum[] }) {
  const height = 175;
  const margin = { top: 18, right: 36, bottom: 28, left: 148 };
  const innerW = Math.max(120, width - margin.left - margin.right);
  const innerH = height - margin.top - margin.bottom;

  const xMax = Math.max(80, ...data.map((d) => d.days + 5));
  const xScale = scaleLinear<number>({
    domain: [0, xMax],
    range: [0, innerW],
  });
  const yScale = scaleBand<string>({
    domain: data.map((d) => d.label),
    range: [0, innerH],
    padding: 0.3,
  });

  const limitX = xScale(45);

  return (
    <svg width={width} height={height}>
      <Group left={margin.left} top={margin.top}>
        {data.map((d) => {
          const barW = xScale(d.days);
          const barY = yScale(d.label) ?? 0;
          const barH = yScale.bandwidth();
          return (
            <g key={d.label}>
              <Bar x={0} y={barY} width={barW} height={barH} fill={d.color} rx={5} />
              <text
                x={barW + 6}
                y={barY + barH / 2 + 4}
                fontSize={11}
                fontWeight={700}
                fill={d.days > 45 ? '#b91c1c' : '#047857'}
              >
                {`${d.days}d`}
              </text>
            </g>
          );
        })}

        {/* 45-Day Federal IDEA Part C Ceiling */}
        <Line
          from={{ x: limitX, y: -4 }}
          to={{ x: limitX, y: innerH }}
          stroke="#dc2626"
          strokeWidth={2}
          strokeDasharray="4,3"
        />
        <text x={limitX + 4} y={8} fontSize={10} fontWeight={700} fill="#dc2626">
          45d Limit
        </text>

        <AxisBottom
          top={innerH}
          scale={xScale}
          numTicks={5}
          stroke="#cbd5e1"
          tickStroke="#cbd5e1"
          tickLabelProps={() => ({ fill: '#475569', fontSize: 10, textAnchor: 'middle' })}
        />
        <AxisLeft
          scale={yScale}
          stroke="#cbd5e1"
          tickStroke="#cbd5e1"
          tickLabelProps={() => ({
            fill: '#0f172a',
            fontSize: 10.5,
            fontWeight: 600,
            textAnchor: 'end',
            dy: '0.33em',
          })}
        />
      </Group>
    </svg>
  );
}

export default function VisxClockChart({
  avoidedDays,
  recommendedDays,
  fastTrackDays,
}: {
  avoidedDays: number;
  recommendedDays: number;
  fastTrackDays: number;
}) {
  const data: ClockDatum[] = [
    { label: 'Fax Bounce (4-Hop)', days: avoidedDays, color: '#ef4444' },
    { label: 'Recommended (3-Hop)', days: recommendedDays, color: '#10b981' },
    { label: 'Fast-Track (2-Hop)', days: fastTrackDays, color: '#059669' },
  ];

  return (
    <div className="w-full h-[165px]">
      <ParentSize>
        {({ width }) => (width > 0 ? <ClockChartInner width={width} data={data} /> : null)}
      </ParentSize>
    </div>
  );
}
