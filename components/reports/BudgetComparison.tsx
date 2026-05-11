'use client';

import type { BudgetComparison as BudgetComparisonRow } from '../../types/simulator';

type Props = {
  rows: BudgetComparisonRow[];
};

export function BudgetComparison({ rows }: Props) {
  return (
    <div className="overflow-x-auto rounded-lg border border-slate-200">
      <table className="min-w-[640px] divide-y divide-slate-200 text-sm">
        <thead className="bg-slate-50 text-left text-xs font-semibold text-slate-500">
          <tr>
            <th className="px-3 py-3 text-left">項目</th>
            <th className="px-3 py-3 text-right">現状</th>
            <th className="px-3 py-3 text-right">予算</th>
            <th className="px-3 py-3 text-right">差額</th>
            <th className="px-3 py-3 text-right">達成率</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200 bg-white">
          {rows.map((row) => (
            <tr key={row.item}>
              <td className="px-3 py-3 font-medium text-slate-900">{row.item}</td>
              <td className="px-3 py-3 text-right tabular-nums text-slate-700">{formatCurrency(row.current)}</td>
              <td className="px-3 py-3 text-right tabular-nums text-slate-700">{formatCurrency(row.target)}</td>
              <td className="px-3 py-3 text-right tabular-nums font-semibold text-slate-900">
                {formatDifference(row.difference)}
              </td>
              <td className="px-3 py-3 text-right tabular-nums text-slate-700">{formatPercent(row.achievementRate)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function formatCurrency(value: number) {
  return new Intl.NumberFormat('ja-JP', {
    style: 'currency',
    currency: 'JPY',
    maximumFractionDigits: 0,
  }).format(value);
}

function formatDifference(value: number) {
  if (value < 0) {
    return `▲${formatCurrency(Math.abs(value))}`;
  }
  return formatCurrency(value);
}

function formatPercent(value: number) {
  return `${(value * 100).toFixed(1)}%`;
}
