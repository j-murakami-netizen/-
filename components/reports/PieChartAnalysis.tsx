'use client';

import type { PieChartAnalysis as PieChartAnalysisData, PieChartGroup } from '../../types/simulator';

type Props = {
  analysis: PieChartAnalysisData;
};

export function PieChartAnalysis({ analysis }: Props) {
  const groups = [analysis.revenueComposition, analysis.costComposition, analysis.patientComposition];

  return (
    <div className="grid gap-4 xl:grid-cols-3">
      {groups.map((group) => (
        <PieChartCard key={group.title} group={group} />
      ))}
    </div>
  );
}

function PieChartCard({ group }: { group: PieChartGroup }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h4 className="text-sm font-semibold text-slate-900">{group.title}</h4>
          <p className="mt-1 text-xs leading-5 text-slate-500">{group.insight}</p>
        </div>
        <div className="text-right text-xs text-slate-500">
          合計
          <div className="mt-1 font-semibold tabular-nums text-slate-900">{formatValue(group.total, group.unitLabel)}</div>
        </div>
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-[150px_minmax(0,1fr)] xl:grid-cols-1">
        <div className="flex justify-center">
          {group.segments.length > 0 ? (
            <svg viewBox="0 0 120 120" className="h-36 w-36" role="img" aria-label={`${group.title}の円グラフ`}>
              {buildSlices(group).map((slice) => (
                <path key={slice.label} d={slice.path} fill={slice.color} stroke="#ffffff" strokeWidth="2" />
              ))}
              <circle cx="60" cy="60" r="34" fill="#ffffff" />
              <text x="60" y="56" textAnchor="middle" className="fill-slate-500 text-[10px] font-semibold">
                最大構成
              </text>
              <text x="60" y="72" textAnchor="middle" className="fill-slate-900 text-[13px] font-bold">
                {formatPercent(group.segments[0]?.ratio ?? 0)}
              </text>
            </svg>
          ) : (
            <div className="flex h-36 w-36 items-center justify-center rounded-full border border-dashed border-slate-300 text-xs text-slate-400">
              未入力
            </div>
          )}
        </div>

        <div className="space-y-2">
          {group.segments.length === 0 ? (
            <div className="rounded-md bg-slate-50 px-3 py-2 text-xs text-slate-500">入力値が0のため分析対象がありません。</div>
          ) : (
            group.segments.map((segment) => (
              <div key={segment.label} className="flex items-start justify-between gap-3 text-xs">
                <div className="flex min-w-0 items-start gap-2">
                  <span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: segment.color }} />
                  <span className="break-words text-slate-600">{segment.label}</span>
                </div>
                <span className="shrink-0 text-right tabular-nums text-slate-900">{formatPercent(segment.ratio)}</span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

function buildSlices(group: PieChartGroup) {
  let current = 0;

  return group.segments.map((segment) => {
    const start = current;
    const end = current + segment.ratio;
    current = end;

    return {
      label: segment.label,
      color: segment.color,
      path: describeArc(60, 60, 52, start * 360 - 90, end * 360 - 90),
    };
  });
}

function describeArc(cx: number, cy: number, radius: number, startAngle: number, endAngle: number): string {
  if (endAngle - startAngle >= 359.99) {
    return [
      `M ${cx} ${cy - radius}`,
      `A ${radius} ${radius} 0 1 1 ${cx - 0.01} ${cy - radius}`,
      `A ${radius} ${radius} 0 1 1 ${cx} ${cy - radius}`,
      `L ${cx} ${cy}`,
      'Z',
    ].join(' ');
  }

  const start = polarToCartesian(cx, cy, radius, endAngle);
  const end = polarToCartesian(cx, cy, radius, startAngle);
  const largeArcFlag = endAngle - startAngle <= 180 ? '0' : '1';

  return [`M ${cx} ${cy}`, `L ${start.x} ${start.y}`, `A ${radius} ${radius} 0 ${largeArcFlag} 0 ${end.x} ${end.y}`, 'Z'].join(
    ' ',
  );
}

function polarToCartesian(cx: number, cy: number, radius: number, angleInDegrees: number) {
  const angleInRadians = (angleInDegrees * Math.PI) / 180;
  return {
    x: cx + radius * Math.cos(angleInRadians),
    y: cy + radius * Math.sin(angleInRadians),
  };
}

function formatPercent(value: number) {
  return `${(value * 100).toFixed(1)}%`;
}

function formatValue(value: number, unitLabel: string) {
  if (unitLabel === '円') {
    return new Intl.NumberFormat('ja-JP', {
      style: 'currency',
      currency: 'JPY',
      maximumFractionDigits: 0,
    }).format(value);
  }

  return `${value.toFixed(1)}${unitLabel}`;
}
