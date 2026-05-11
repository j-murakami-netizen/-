'use client';

import type { GapAnalysisResult } from '../../types/simulator';

type Props = {
  result: GapAnalysisResult;
};

export function GapAnalysisTable({ result }: Props) {
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
          <div className="text-xs font-medium text-slate-500">月間売上予算まであと</div>
          <div className="mt-1 text-lg font-semibold tabular-nums text-slate-950">
            {formatCurrency(result.monthlyRevenueGap)}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
          <div className="text-xs font-medium text-slate-500">月間利益予算まであと</div>
          <div className="mt-1 text-lg font-semibold tabular-nums text-slate-950">
            {formatCurrency(result.monthlyProfitGap)}
          </div>
        </div>
      </div>

      <div className="overflow-x-auto rounded-lg border border-slate-200">
        <table className="min-w-[820px] divide-y divide-slate-200 text-sm">
          <thead className="bg-slate-50 text-left text-xs font-semibold text-slate-500">
            <tr>
              <th className="px-3 py-3 text-right">優先順位</th>
              <th className="px-3 py-3 text-left">医療区分</th>
              <th className="px-3 py-3 text-right">区分番号</th>
              <th className="px-3 py-3 text-left">ADL区分</th>
              <th className="px-3 py-3 text-right">必要追加人数</th>
              <th className="px-3 py-3 text-right">想定増収</th>
              <th className="px-3 py-3 text-left">備考</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 bg-white">
            {result.suggestions.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-3 py-8 text-center text-slate-500">
                  追加提案はありません
                </td>
              </tr>
            ) : (
              result.suggestions.map((suggestion) => (
                <tr key={`${suggestion.priority}-${suggestion.medicalCategory}-${suggestion.adlCategory}`}>
                  <td className="px-3 py-3 text-right tabular-nums text-slate-700">{suggestion.priority}</td>
                  <td className="px-3 py-3 text-left font-medium text-slate-900">{suggestion.medicalCategory}</td>
                  <td className="px-3 py-3 text-right tabular-nums text-slate-700">{suggestion.categoryNumber}</td>
                  <td className="px-3 py-3 text-left text-slate-700">{suggestion.adlCategory}</td>
                  <td className="px-3 py-3 text-right tabular-nums font-semibold text-slate-900">
                    +{suggestion.requiredAdditionalPatients}名
                  </td>
                  <td className="px-3 py-3 text-right tabular-nums text-slate-700">
                    {formatCurrency(suggestion.expectedRevenueIncrease)}
                  </td>
                  <td className="px-3 py-3 text-left text-slate-600">{suggestion.note}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="rounded-lg border border-brand-200 bg-brand-50 px-4 py-3 text-sm leading-7 text-slate-700">
        {result.improvementComment}
      </div>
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
