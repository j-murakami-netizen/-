'use client';

import type { ComparisonMode, MonthlyComparisonAnalysis, MonthlyResult } from '../../types/simulator';

type Props = {
  targetMonth: string;
  memo: string;
  results: MonthlyResult[];
  analysis: MonthlyComparisonAnalysis;
  comparisonMode: ComparisonMode;
  customComparisonMonth: string;
  saving: boolean;
  message?: string;
  errorMessage?: string;
  onTargetMonthChange: (value: string) => void;
  onMemoChange: (value: string) => void;
  onComparisonModeChange: (value: ComparisonMode) => void;
  onCustomComparisonMonthChange: (value: string) => void;
  onSaveMonthlyResult: () => Promise<void>;
  onDeleteMonthlyResult: (id: string) => Promise<void>;
};

const comparisonModeOptions: Array<{ value: ComparisonMode; label: string }> = [
  { value: 'previous_month', label: '前月比較' },
  { value: 'three_months', label: '3カ月比較' },
  { value: 'previous_year', label: '前年同月比較' },
  { value: 'custom', label: '任意期間比較' },
];

export function AnalysisPanel({
  targetMonth,
  memo,
  results,
  analysis,
  comparisonMode,
  customComparisonMonth,
  saving,
  message,
  errorMessage,
  onTargetMonthChange,
  onMemoChange,
  onComparisonModeChange,
  onCustomComparisonMonthChange,
  onSaveMonthlyResult,
  onDeleteMonthlyResult,
}: Props) {
  return (
    <section className="space-y-5 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">分析</h2>
          <p className="mt-1 text-sm text-slate-500">保存済み月次実績から、数値レビューとPDCAを表示します。</p>
        </div>
        <button
          type="button"
          className="rounded-md bg-slate-950 px-3 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
          disabled={saving || !targetMonth}
          onClick={onSaveMonthlyResult}
        >
          {saving ? '保存中...' : 'この月の実績を保存'}
        </button>
      </div>

      <div className="grid gap-4 lg:grid-cols-[220px_minmax(0,1fr)]">
        <label className="space-y-2 text-sm text-slate-700">
          <span className="font-medium text-slate-800">対象年月</span>
          <input
            type="month"
            value={targetMonth}
            className="w-full rounded-md border border-slate-300 px-3 py-2.5 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
            onChange={(event) => onTargetMonthChange(event.target.value)}
          />
        </label>
        <label className="space-y-2 text-sm text-slate-700">
          <span className="font-medium text-slate-800">月次メモ</span>
          <input
            value={memo}
            className="w-full rounded-md border border-slate-300 px-3 py-2.5 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
            onChange={(event) => onMemoChange(event.target.value)}
          />
        </label>
      </div>

      {message ? <div className="rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-700">{message}</div> : null}
      {errorMessage ? <div className="rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-700">{errorMessage}</div> : null}

      <div className="grid gap-4 lg:grid-cols-[220px_220px_minmax(0,1fr)]">
        <label className="space-y-2 text-sm text-slate-700">
          <span className="font-medium text-slate-800">比較パターン</span>
          <select
            value={comparisonMode}
            className="w-full rounded-md border border-slate-300 px-3 py-2.5 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
            onChange={(event) => onComparisonModeChange(event.target.value as ComparisonMode)}
          >
            {comparisonModeOptions.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-2 text-sm text-slate-700">
          <span className="font-medium text-slate-800">比較対象月</span>
          <input
            type="month"
            value={customComparisonMonth}
            disabled={comparisonMode !== 'custom'}
            className="w-full rounded-md border border-slate-300 px-3 py-2.5 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100 disabled:bg-slate-100 disabled:text-slate-400"
            onChange={(event) => onCustomComparisonMonthChange(event.target.value)}
          />
        </label>
        <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">
          保存済み月次データ: <span className="font-semibold tabular-nums text-slate-900">{results.length}件</span>
          <div className="mt-1 text-xs text-slate-500">比較対象: {analysis.comparison?.targetMonth ?? '対象データなし'}</div>
        </div>
      </div>

      <ReviewCard analysis={analysis} />
      <MetricComparisonTable analysis={analysis} />
      <TrendCharts results={analysis.trend.length > 0 ? analysis.trend : results.slice(0, 6)} />
      <SavedResultsTable results={results} onDelete={onDeleteMonthlyResult} />
    </section>
  );
}

function ReviewCard({ analysis }: { analysis: MonthlyComparisonAnalysis }) {
  return (
    <div className="rounded-lg border border-brand-200 bg-brand-50 p-4">
      <h3 className="text-sm font-semibold text-slate-900">オートレビュー</h3>
      <p className="mt-2 text-sm leading-7 text-slate-700">{analysis.review.summary}</p>
      <div className="mt-4 grid gap-3 lg:grid-cols-3">
        <ReviewList title="良い兆候" items={analysis.review.strengths} emptyText="明確な改善項目はまだありません。" />
        <ReviewList title="注意点" items={analysis.review.risks} emptyText="大きな悪化シグナルはありません。" />
        <ReviewList title="次の確認" items={analysis.review.actions} emptyText="比較データを増やすと確認項目が出ます。" />
      </div>
      <div className="mt-4">
        <h4 className="text-xs font-semibold text-slate-500">PDCA提案</h4>
        <div className="mt-2 grid gap-3 lg:grid-cols-4">
          <ReviewList title="Plan" items={analysis.review.pdca.plan} emptyText="比較データ保存後に表示されます。" />
          <ReviewList title="Do" items={analysis.review.pdca.do} emptyText="比較データ保存後に表示されます。" />
          <ReviewList title="Check" items={analysis.review.pdca.check} emptyText="比較データ保存後に表示されます。" />
          <ReviewList title="Act" items={analysis.review.pdca.act} emptyText="比較データ保存後に表示されます。" />
        </div>
      </div>
    </div>
  );
}

function ReviewList({ title, items, emptyText }: { title: string; items: string[]; emptyText: string }) {
  return (
    <div className="rounded-md border border-white/70 bg-white px-3 py-3">
      <div className="text-xs font-semibold text-slate-500">{title}</div>
      <div className="mt-2 space-y-2 text-sm leading-6 text-slate-700">
        {items.length > 0 ? items.map((item) => <div key={item}>{item}</div>) : <div className="text-slate-400">{emptyText}</div>}
      </div>
    </div>
  );
}

function MetricComparisonTable({ analysis }: { analysis: MonthlyComparisonAnalysis }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-slate-200">
      <table className="min-w-[860px] divide-y divide-slate-200 text-sm">
        <thead className="bg-slate-50 text-left text-xs font-semibold text-slate-500">
          <tr>
            <th className="px-3 py-3">項目</th>
            <th className="px-3 py-3 text-right">現状</th>
            <th className="px-3 py-3 text-right">比較対象</th>
            <th className="px-3 py-3 text-right">差分</th>
            <th className="px-3 py-3 text-right">増減率</th>
            <th className="px-3 py-3">評価</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200 bg-white">
          {analysis.metrics.length === 0 ? (
            <tr>
              <td colSpan={6} className="px-3 py-8 text-center text-slate-500">
                比較対象の月次データがありません
              </td>
            </tr>
          ) : (
            analysis.metrics.map((metricItem) => {
              const favorable =
                metricItem.favorableDirection === 'increase' ? metricItem.difference >= 0 : metricItem.difference <= 0;
              return (
                <tr key={metricItem.key}>
                  <td className="px-3 py-3 font-medium text-slate-900">{metricItem.label}</td>
                  <td className="px-3 py-3 text-right tabular-nums text-slate-700">{formatByUnit(metricItem.current, metricItem.unit)}</td>
                  <td className="px-3 py-3 text-right tabular-nums text-slate-700">{formatByUnit(metricItem.comparison, metricItem.unit)}</td>
                  <td className={`px-3 py-3 text-right tabular-nums font-semibold ${favorable ? 'text-emerald-700' : 'text-rose-700'}`}>
                    {formatSigned(metricItem.difference, metricItem.unit)}
                  </td>
                  <td className="px-3 py-3 text-right tabular-nums text-slate-700">{formatPercent(metricItem.changeRate)}</td>
                  <td className={favorable ? 'px-3 py-3 text-emerald-700' : 'px-3 py-3 text-rose-700'}>
                    {favorable ? '改善' : '要確認'}
                  </td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
}

function TrendCharts({ results }: { results: MonthlyResult[] }) {
  const sorted = [...results].sort((a, b) => a.targetMonth.localeCompare(b.targetMonth));
  const charts = [
    { label: '売上推移', values: sorted.map((item) => ({ month: item.targetMonth, value: item.revenue })), unit: 'currency' as const },
    { label: '利益推移', values: sorted.map((item) => ({ month: item.targetMonth, value: item.profit })), unit: 'currency' as const },
    { label: '稼働患者数推移', values: sorted.map((item) => ({ month: item.targetMonth, value: item.activePatients })), unit: 'patients' as const },
    { label: '人件費率推移', values: sorted.map((item) => ({ month: item.targetMonth, value: item.laborCostRatio })), unit: 'percent' as const },
  ];

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {charts.map((chart) => (
        <div key={chart.label} className="rounded-lg border border-slate-200 bg-white p-4">
          <h3 className="text-sm font-semibold text-slate-900">{chart.label}</h3>
          <MiniLineChart values={chart.values} unit={chart.unit} />
        </div>
      ))}
    </div>
  );
}

function MiniLineChart({ values, unit }: { values: Array<{ month: string; value: number }>; unit: 'currency' | 'percent' | 'patients' }) {
  if (values.length === 0) {
    return <div className="mt-3 rounded-md bg-slate-50 px-3 py-8 text-center text-sm text-slate-500">データがありません</div>;
  }

  const width = 320;
  const height = 120;
  const min = Math.min(...values.map((item) => item.value));
  const max = Math.max(...values.map((item) => item.value));
  const range = max - min || 1;
  const points = values.map((item, index) => {
    const x = values.length === 1 ? width / 2 : (index / (values.length - 1)) * width;
    const y = height - ((item.value - min) / range) * (height - 20) - 10;
    return { ...item, x, y };
  });
  const path = points.map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`).join(' ');

  return (
    <div className="mt-3">
      <svg viewBox={`0 0 ${width} ${height}`} className="h-36 w-full" role="img">
        <path d={path} fill="none" stroke="#497685" strokeWidth="3" strokeLinecap="round" />
        {points.map((point) => (
          <circle key={point.month} cx={point.x} cy={point.y} r="4" fill="#497685" />
        ))}
      </svg>
      <div className="flex justify-between gap-2 text-xs text-slate-500">
        <span>{values[0]?.month}</span>
        <span className="font-semibold text-slate-900">{formatByUnit(values.at(-1)?.value ?? 0, unit)}</span>
        <span>{values.at(-1)?.month}</span>
      </div>
    </div>
  );
}

function SavedResultsTable({ results, onDelete }: { results: MonthlyResult[]; onDelete: (id: string) => Promise<void> }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-slate-200">
      <table className="min-w-[900px] divide-y divide-slate-200 text-sm">
        <thead className="bg-slate-50 text-left text-xs font-semibold text-slate-500">
          <tr>
            <th className="px-3 py-3">対象月</th>
            <th className="px-3 py-3">予算期間</th>
            <th className="px-3 py-3 text-right">売上</th>
            <th className="px-3 py-3 text-right">費用</th>
            <th className="px-3 py-3 text-right">利益</th>
            <th className="px-3 py-3">メモ</th>
            <th className="px-3 py-3">操作</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200 bg-white">
          {results.length === 0 ? (
            <tr>
              <td colSpan={7} className="px-3 py-8 text-center text-slate-500">
                保存済み月次データがありません
              </td>
            </tr>
          ) : (
            results.map((item) => (
              <tr key={item.id ?? item.targetMonth}>
                <td className="px-3 py-3 font-medium text-slate-900">{item.targetMonth}</td>
                <td className="px-3 py-3 text-slate-600">{formatBudgetPeriod(item)}</td>
                <td className="px-3 py-3 text-right tabular-nums">{formatCurrency(item.revenue)}</td>
                <td className="px-3 py-3 text-right tabular-nums">{formatCurrency(item.cost)}</td>
                <td className="px-3 py-3 text-right tabular-nums">{formatCurrency(item.profit)}</td>
                <td className="max-w-[220px] break-words px-3 py-3 text-slate-600">{item.memo}</td>
                <td className="px-3 py-3">
                  <button
                    type="button"
                    className="rounded-md border border-slate-300 px-2 py-1 text-xs font-semibold text-slate-600 transition hover:border-rose-300 hover:text-rose-700 disabled:opacity-40"
                    disabled={!item.id}
                    onClick={() => item.id && onDelete(item.id)}
                  >
                    削除
                  </button>
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

function formatBudgetPeriod(result: MonthlyResult) {
  if (result.budgetPeriodStart && result.budgetPeriodEnd) {
    return `${result.budgetPeriodStart} - ${result.budgetPeriodEnd}`;
  }
  return result.budgetPeriodType;
}

function formatSigned(value: number, unit: 'currency' | 'percent' | 'patients' | 'beds' | 'number') {
  const sign = value > 0 ? '+' : value < 0 ? '▲' : '';
  return `${sign}${formatByUnit(Math.abs(value), unit)}`;
}

function formatByUnit(value: number, unit: 'currency' | 'percent' | 'patients' | 'beds' | 'number') {
  if (unit === 'currency') {
    return formatCurrency(value);
  }
  if (unit === 'percent') {
    return formatPercent(value);
  }
  if (unit === 'patients') {
    return `${value.toFixed(1)}人`;
  }
  if (unit === 'beds') {
    return `${value.toFixed(1)}床`;
  }
  return value.toFixed(1);
}

function formatCurrency(value: number) {
  return new Intl.NumberFormat('ja-JP', {
    style: 'currency',
    currency: 'JPY',
    maximumFractionDigits: 0,
  }).format(value);
}

function formatPercent(value: number) {
  return `${(value * 100).toFixed(1)}%`;
}
