import type {
  AddonState,
  BudgetTarget,
  BasicCondition,
  ComparisonMetric,
  ComparisonMode,
  CostInput,
  DashboardValues,
  MonthlyComparisonAnalysis,
  MonthlyResult,
  PatientGroupCalculation,
  StaffAssignmentCalculation,
} from '../types/simulator';

type BuildMonthlyResultInput = {
  targetMonth: string;
  memo?: string;
  dashboard: DashboardValues;
  basicCondition: BasicCondition;
  budgetTarget: BudgetTarget;
  patientRows: PatientGroupCalculation[];
  staffRows: StaffAssignmentCalculation[];
  costInput: CostInput;
  addons: AddonState[];
};

export function buildMonthlyResult({
  targetMonth,
  memo,
  dashboard,
  budgetTarget,
  basicCondition,
  patientRows,
  staffRows,
  costInput,
  addons,
}: BuildMonthlyResultInput): MonthlyResult {
  const budgetShortfall = Math.max(0, budgetTarget.monthlyRevenueTarget - dashboard.totalRevenue);
  const monthlyRevenuePerPatient = dashboard.avgDailyUnitPrice * basicCondition.daysPerMonth;
  const requiredAdditionalPatients =
    monthlyRevenuePerPatient > 0 && budgetShortfall > 0
      ? Math.ceil(budgetShortfall / monthlyRevenuePerPatient)
      : 0;

  return {
    targetMonth,
    budgetPeriodType: budgetTarget.periodType,
    budgetPeriodStart: budgetTarget.periodStart,
    budgetPeriodEnd: budgetTarget.periodEnd,
    revenue: dashboard.totalRevenue,
    cost: dashboard.totalCost,
    profit: dashboard.profit,
    profitMargin: dashboard.profitMargin,
    budgetAchievementRate: budgetTarget.monthlyRevenueTarget > 0 ? dashboard.totalRevenue / budgetTarget.monthlyRevenueTarget : 0,
    budgetShortfall,
    vacantBeds: Math.max(0, basicCondition.totalBeds - dashboard.operatingPatients),
    requiredAdditionalPatients,
    activePatients: dashboard.operatingPatients,
    dailyRevenuePerPatient: dashboard.avgDailyUnitPrice,
    requiredStaffCount: dashboard.totalRequiredStaff,
    laborCostRatio: dashboard.personnelCostRate,
    breakEvenOccupancyRate: dashboard.breakEvenOccupancyRate,
    patientMixJson: patientRows,
    staffingJson: staffRows,
    costDetailJson: costInput,
    addonJson: addons,
    memo,
  };
}

export function analyzeMonthlyResults(
  results: MonthlyResult[],
  currentMonth: string,
  mode: ComparisonMode,
  customComparisonMonth?: string,
): MonthlyComparisonAnalysis {
  const sorted = [...results].sort((a, b) => a.targetMonth.localeCompare(b.targetMonth));
  const current = sorted.find((item) => item.targetMonth === currentMonth) ?? sorted.at(-1);
  const comparisonMonth = current ? getComparisonMonth(current.targetMonth, mode, customComparisonMonth) : undefined;
  const comparison = comparisonMonth ? sorted.find((item) => item.targetMonth === comparisonMonth) : undefined;
  const metrics = current && comparison ? buildComparisonMetrics(current, comparison) : [];
  const trend = buildTrend(sorted, current?.targetMonth, mode);

  return {
    current,
    comparison,
    mode,
    metrics,
    review: buildAnalysisReview(current, comparison, metrics, trend),
    trend,
  };
}

function buildComparisonMetrics(current: MonthlyResult, comparison: MonthlyResult): ComparisonMetric[] {
  return [
    metric('revenue', '売上', current.revenue, comparison.revenue, 'currency', 'increase'),
    metric('cost', '費用', current.cost, comparison.cost, 'currency', 'decrease'),
    metric('profit', '利益', current.profit, comparison.profit, 'currency', 'increase'),
    metric('profitMargin', '利益率', current.profitMargin, comparison.profitMargin, 'percent', 'increase'),
    metric('budgetAchievementRate', '予算達成率', current.budgetAchievementRate, comparison.budgetAchievementRate, 'percent', 'increase'),
    metric('activePatients', '稼働患者数', current.activePatients, comparison.activePatients, 'patients', 'increase'),
    metric('vacantBeds', '空床数', current.vacantBeds, comparison.vacantBeds, 'beds', 'decrease'),
    metric('laborCostRatio', '人件費率', current.laborCostRatio, comparison.laborCostRatio, 'percent', 'decrease'),
    metric('dailyRevenuePerPatient', '患者単価', current.dailyRevenuePerPatient, comparison.dailyRevenuePerPatient, 'currency', 'increase'),
  ];
}

function metric(
  key: ComparisonMetric['key'],
  label: string,
  current: number,
  comparison: number,
  unit: ComparisonMetric['unit'],
  favorableDirection: ComparisonMetric['favorableDirection'],
): ComparisonMetric {
  const difference = current - comparison;

  return {
    key,
    label,
    current,
    comparison,
    difference,
    changeRate: comparison !== 0 ? difference / Math.abs(comparison) : 0,
    unit,
    favorableDirection,
  };
}

function buildAnalysisReview(
  current: MonthlyResult | undefined,
  comparison: MonthlyResult | undefined,
  metrics: ComparisonMetric[],
  trend: MonthlyResult[],
) {
  if (!current) {
    return {
      summary: '月次実績が未保存です。対象月の実績を保存すると、比較レビューとPDCA提案を表示します。',
      strengths: [],
      risks: ['比較対象となる月次データがありません。'],
      actions: ['月次実績を2カ月以上保存してください。'],
      pdca: buildPdca([], ['比較データが不足しています。'], ['対象月の実績を保存してください。']),
    };
  }

  if (!comparison) {
    return {
      summary: `${current.targetMonth} の実績は保存済みですが、比較対象月が見つかりません。`,
      strengths: [],
      risks: ['比較対象がないため、増減評価はまだできません。'],
      actions: ['前月、3カ月前、前年同月などの月次実績を保存してください。'],
      pdca: buildPdca([], ['比較対象が不足しています。'], ['比較対象月の実績を保存してください。'], current),
    };
  }

  const revenue = findMetric(metrics, 'revenue');
  const cost = findMetric(metrics, 'cost');
  const profit = findMetric(metrics, 'profit');
  const profitMargin = findMetric(metrics, 'profitMargin');
  const activePatients = findMetric(metrics, 'activePatients');
  const vacantBeds = findMetric(metrics, 'vacantBeds');
  const laborCostRatio = findMetric(metrics, 'laborCostRatio');
  const dailyRevenuePerPatient = findMetric(metrics, 'dailyRevenuePerPatient');
  const strengths: string[] = [];
  const risks: string[] = [];
  const actions: string[] = [];

  if (revenue.difference > 0) {
    strengths.push(`売上は比較対象より${formatCurrency(revenue.difference)}増加しています。`);
  } else if (revenue.difference < 0) {
    risks.push(`売上は比較対象より${formatCurrency(Math.abs(revenue.difference))}減少しています。`);
    actions.push('患者数、患者単価、加算取得状況のどこで売上差が出ているかを確認してください。');
  }

  if (profit.difference > 0) {
    strengths.push(`利益は${formatCurrency(profit.difference)}改善しています。`);
  } else if (profit.difference < 0) {
    risks.push(`利益は${formatCurrency(Math.abs(profit.difference))}悪化しています。`);
    actions.push('費用増加と売上減少のどちらが利益悪化の主因かを確認してください。');
  }

  if (revenue.difference > 0 && cost.difference > revenue.difference) {
    risks.push('売上は増えていますが、費用増加が売上増加を上回っています。');
    actions.push('人件費、材料費、委託費など増加幅の大きい費目を優先して確認してください。');
  }

  if (profitMargin.difference < 0) {
    risks.push(`利益率は${formatPercent(Math.abs(profitMargin.difference))}低下しています。`);
  } else if (profitMargin.difference > 0) {
    strengths.push(`利益率は${formatPercent(profitMargin.difference)}改善しています。`);
  }

  if (activePatients.difference < 0) {
    risks.push(`稼働患者数は${Math.abs(activePatients.difference).toFixed(1)}人減少しています。`);
    actions.push('空床発生のタイミング、退院数、入院受入状況を確認してください。');
  } else if (activePatients.difference > 0) {
    strengths.push(`稼働患者数は${activePatients.difference.toFixed(1)}人増加しています。`);
  }

  if (vacantBeds.difference > 0) {
    risks.push(`空床数は${vacantBeds.difference.toFixed(1)}床増加しています。`);
  }

  if (dailyRevenuePerPatient.difference < 0) {
    risks.push(`患者1人1日単価は${formatCurrency(Math.abs(dailyRevenuePerPatient.difference))}低下しています。`);
    actions.push('医療区分、ADL区分、加算取得状況の構成変化を確認してください。');
  }

  if (laborCostRatio.difference > 0) {
    risks.push(`人件費率は${formatPercent(laborCostRatio.difference)}上昇しています。`);
    actions.push('必要配置、単価、稼働患者数のバランスを確認してください。');
  }

  if (current.budgetShortfall > 0) {
    risks.push(`月間売上予算まで${formatCurrency(current.budgetShortfall)}不足しています。`);
  } else if (current.budgetAchievementRate >= 1) {
    strengths.push('月間売上予算は達成しています。');
  }

  const profitTrend = detectTrend(trend.map((item) => item.profit));
  if (profitTrend === 'down') {
    risks.push('直近推移では利益が低下傾向です。');
  } else if (profitTrend === 'up') {
    strengths.push('直近推移では利益が改善傾向です。');
  }

  return {
    summary: buildSummary(current, comparison, revenue.difference, profit.difference, profitMargin.difference),
    strengths: unique(strengths).slice(0, 5),
    risks: unique(risks).slice(0, 6),
    actions: unique(actions).slice(0, 5),
    pdca: buildPdca(strengths, risks, actions, current, revenue, profit),
  };
}

function buildPdca(
  strengths: string[],
  risks: string[],
  actions: string[],
  current?: MonthlyResult,
  revenue?: ComparisonMetric,
  profit?: ComparisonMetric,
) {
  const plan: string[] = [];
  const doItems: string[] = [];
  const check: string[] = [];
  const act: string[] = [];

  if (!current) {
    return {
      plan: ['比較レビューに必要な月次実績を保存する。'],
      do: ['対象月のシミュレーション結果を月次実績として保存する。'],
      check: ['保存済み月数が2カ月以上になっているか確認する。'],
      act: ['比較可能なデータが揃ったら、売上・費用・利益・稼働の差分を確認する。'],
    };
  }

  if (current.budgetShortfall > 0) {
    plan.push(`月間売上予算不足 ${formatCurrency(current.budgetShortfall)} の解消を優先テーマにする。`);
  }
  if (profit && profit.difference < 0) {
    plan.push('利益悪化の要因を売上要因と費用要因に分ける。');
  }
  if (revenue && revenue.difference < 0) {
    plan.push('売上減少の要因を稼働患者数、患者単価、加算取得で分解する。');
  }
  if (plan.length === 0) {
    plan.push('改善している指標を維持し、利益率と人件費率の悪化がないか監視する。');
  }

  doItems.push(...actions.slice(0, 3));
  if (current.requiredAdditionalPatients > 0) {
    doItems.push(`予算達成に必要な追加患者 ${current.requiredAdditionalPatients}人 の受入可能性を確認する。`);
  }
  if (doItems.length === 0) {
    doItems.push('現状の患者構成、加算取得、人員配置を維持し、月次で同じ指標を保存する。');
  }

  check.push('翌月の売上、利益、利益率、稼働患者数、患者単価、人件費率を同じ条件で比較する。');
  check.push('実施した施策が売上増、費用抑制、空床減少のどこに効いたか確認する。');
  if (strengths.length > 0) {
    check.push('改善した指標が一時的な変動か、継続傾向かを3カ月推移で確認する。');
  }

  if (risks.length > 0) {
    act.push('悪化している指標は原因別に担当と対応期限を決め、次月の確認項目にする。');
  }
  if (current.budgetAchievementRate < 1) {
    act.push('予算未達が続く場合は、患者構成目標、加算取得方針、費用計画を見直す。');
  } else {
    act.push('予算達成している場合は、現在の患者構成と運用を標準化する。');
  }
  act.push('次回保存時に同じ比較パターンでレビューし、PDCAの結果をメモへ残す。');

  return {
    plan: unique(plan).slice(0, 4),
    do: unique(doItems).slice(0, 5),
    check: unique(check).slice(0, 4),
    act: unique(act).slice(0, 4),
  };
}

function buildSummary(current: MonthlyResult, comparison: MonthlyResult, revenueDiff: number, profitDiff: number, profitMarginDiff: number): string {
  const revenueText = revenueDiff >= 0 ? `${formatCurrency(revenueDiff)}増収` : `${formatCurrency(Math.abs(revenueDiff))}減収`;
  const profitText = profitDiff >= 0 ? `${formatCurrency(profitDiff)}増益` : `${formatCurrency(Math.abs(profitDiff))}減益`;
  const marginText = profitMarginDiff >= 0 ? `利益率は${formatPercent(profitMarginDiff)}改善` : `利益率は${formatPercent(Math.abs(profitMarginDiff))}低下`;

  return `${current.targetMonth} は ${comparison.targetMonth} と比べて ${revenueText}、${profitText}です。${marginText}しています。`;
}

function buildTrend(results: MonthlyResult[], currentMonth: string | undefined, mode: ComparisonMode): MonthlyResult[] {
  if (!currentMonth) {
    return results.slice(-3);
  }
  if (mode === 'three_months') {
    const months = [addMonths(currentMonth, -2), addMonths(currentMonth, -1), currentMonth];
    return results.filter((item) => months.includes(item.targetMonth));
  }
  return results.slice(-6);
}

function getComparisonMonth(currentMonth: string, mode: ComparisonMode, customComparisonMonth?: string): string {
  if (mode === 'previous_year') {
    return addMonths(currentMonth, -12);
  }
  if (mode === 'three_months') {
    return addMonths(currentMonth, -3);
  }
  if (mode === 'custom' && customComparisonMonth) {
    return customComparisonMonth;
  }
  return addMonths(currentMonth, -1);
}

function addMonths(month: string, offset: number): string {
  const [yearText, monthText] = month.split('-');
  const date = new Date(Number(yearText), Number(monthText) - 1 + offset, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

function findMetric(metrics: ComparisonMetric[], key: ComparisonMetric['key']): ComparisonMetric {
  return metrics.find((item) => item.key === key) ?? metric(key, String(key), 0, 0, 'number', 'increase');
}

function detectTrend(values: number[]): 'up' | 'down' | 'flat' {
  if (values.length < 3) {
    return 'flat';
  }
  const diff = values[values.length - 1] - values[0];
  const threshold = Math.max(Math.abs(values[0]) * 0.03, 1);
  if (diff > threshold) {
    return 'up';
  }
  if (diff < -threshold) {
    return 'down';
  }
  return 'flat';
}

function unique(values: string[]): string[] {
  return Array.from(new Set(values));
}

function formatCurrency(value: number): string {
  return new Intl.NumberFormat('ja-JP', {
    style: 'currency',
    currency: 'JPY',
    maximumFractionDigits: 0,
  }).format(value);
}

function formatPercent(value: number): string {
  return `${(value * 100).toFixed(1)}%`;
}
