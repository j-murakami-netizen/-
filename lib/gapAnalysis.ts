import type {
  BasicCondition,
  BudgetComparison,
  BudgetTarget,
  DashboardValues,
  GapAnalysisResult,
  PatientGroupCalculation,
  PatientImprovementSuggestion,
} from '../types/simulator';

type GapAnalysisInput = {
  basicCondition: BasicCondition;
  dashboard: DashboardValues;
  patientRows: PatientGroupCalculation[];
  budgetTarget: BudgetTarget;
};

export function calculateBudgetComparison(
  dashboard: DashboardValues,
  budgetTarget: BudgetTarget,
): BudgetComparison[] {
  return [
    buildComparisonRow('月間売上', dashboard.totalRevenue, budgetTarget.monthlyRevenueTarget),
    buildComparisonRow('月間利益', dashboard.profit, budgetTarget.monthlyProfitTarget),
    buildComparisonRow('年間売上', dashboard.totalRevenue * 12, budgetTarget.annualRevenueTarget),
    buildComparisonRow('年間利益', dashboard.profit * 12, budgetTarget.annualProfitTarget),
  ];
}

export function calculateGapAnalysis({
  basicCondition,
  dashboard,
  patientRows,
  budgetTarget,
}: GapAnalysisInput): GapAnalysisResult {
  const monthlyRevenueGap = Math.max(0, budgetTarget.monthlyRevenueTarget - dashboard.totalRevenue);
  const monthlyProfitGap = Math.max(0, budgetTarget.monthlyProfitTarget - dashboard.profit);
  const annualRevenueGap = Math.max(0, budgetTarget.annualRevenueTarget - dashboard.totalRevenue * 12);
  const annualProfitGap = Math.max(0, budgetTarget.annualProfitTarget - dashboard.profit * 12);
  const analysisGap = Math.max(monthlyRevenueGap, monthlyProfitGap);
  const vacantBeds = Math.max(0, basicCondition.totalBeds - dashboard.operatingPatients);
  const vacantBedsRounded = Math.max(0, Math.floor(vacantBeds));
  const suggestions =
    analysisGap > 0 && vacantBedsRounded > 0
      ? buildPatientSuggestions(patientRows, basicCondition.daysPerMonth, analysisGap, vacantBedsRounded)
      : [];
  const bestSuggestion = suggestions[0];
  const recommendedPatientLabel = bestSuggestion
    ? `${bestSuggestion.medicalCategory} / 区分番号${bestSuggestion.categoryNumber} / ${bestSuggestion.adlCategory}`
    : analysisGap <= 0
      ? '予算達成済み'
      : '空床なし';
  const requiredAdditionalPatients = bestSuggestion?.requiredAdditionalPatients ?? 0;
  const improvementComment = buildImprovementComment({
    monthlyRevenue: dashboard.totalRevenue,
    monthlyRevenueGap,
    monthlyProfitGap,
    vacantBeds,
    suggestions,
  });

  return {
    monthlyRevenueGap,
    monthlyProfitGap,
    annualRevenueGap,
    annualProfitGap,
    analysisGap,
    vacantBeds,
    vacantBedsRounded,
    suggestions,
    requiredAdditionalPatients,
    recommendedPatientLabel,
    improvementComment,
  };
}

export function getCategoryNumber(row: Pick<PatientGroupCalculation, 'feeCode' | 'medicalCategory'>): string {
  const feeCodeNumber = row.feeCode?.match(/(\d+)$/)?.[1];
  if (feeCodeNumber) {
    return String(Number(feeCodeNumber));
  }

  const admissionNumber = row.medicalCategory.match(/入院料\s*(\d+)/)?.[1];
  if (admissionNumber) {
    return admissionNumber;
  }

  const categoryNumber = row.medicalCategory.match(/区分番号\s*(\d+)/)?.[1];
  if (categoryNumber) {
    return categoryNumber;
  }

  return '-';
}

function buildComparisonRow(item: string, current: number, target: number): BudgetComparison {
  return {
    item,
    current,
    target,
    difference: current - target,
    achievementRate: target > 0 ? current / target : 0,
  };
}

function buildPatientSuggestions(
  patientRows: PatientGroupCalculation[],
  daysPerMonth: number,
  analysisGap: number,
  vacantBedsRounded: number,
): PatientImprovementSuggestion[] {
  return patientRows
    .map((row) => {
      const monthlyRevenuePerPatient = row.dailyPoints * 10 * daysPerMonth;
      const uncappedRequiredPatients =
        monthlyRevenuePerPatient > 0 ? Math.ceil(analysisGap / monthlyRevenuePerPatient) : 0;
      const requiredAdditionalPatients = Math.min(uncappedRequiredPatients, vacantBedsRounded);

      return {
        row,
        monthlyRevenuePerPatient,
        uncappedRequiredPatients,
        requiredAdditionalPatients,
      };
    })
    .filter((candidate) => candidate.monthlyRevenuePerPatient > 0 && candidate.requiredAdditionalPatients > 0)
    .sort((a, b) => compareSuggestionPriority(a.row, b.row, b.monthlyRevenuePerPatient - a.monthlyRevenuePerPatient))
    .slice(0, 5)
    .map((candidate, index) => ({
      priority: index + 1,
      medicalCategory: candidate.row.medicalCategory,
      categoryNumber: getCategoryNumber(candidate.row),
      adlCategory: candidate.row.adlCategory,
      requiredAdditionalPatients: candidate.requiredAdditionalPatients,
      uncappedRequiredPatients: candidate.uncappedRequiredPatients,
      expectedRevenueIncrease: candidate.requiredAdditionalPatients * candidate.monthlyRevenuePerPatient,
      monthlyRevenuePerPatient: candidate.monthlyRevenuePerPatient,
      note: buildSuggestionNote(index, candidate.requiredAdditionalPatients, candidate.uncappedRequiredPatients),
    }));
}

function compareSuggestionPriority(
  a: PatientGroupCalculation,
  b: PatientGroupCalculation,
  revenueDifference: number,
): number {
  if (revenueDifference !== 0) {
    return revenueDifference;
  }

  const aMedicalRank = getMedicalCategoryRank(a.medicalCategory);
  const bMedicalRank = getMedicalCategoryRank(b.medicalCategory);
  if (aMedicalRank !== bMedicalRank) {
    return bMedicalRank - aMedicalRank;
  }

  const aAdlRank = getAdlRank(a.adlCategory);
  const bAdlRank = getAdlRank(b.adlCategory);
  if (aAdlRank !== bAdlRank) {
    return bAdlRank - aAdlRank;
  }

  return a.medicalCategory.localeCompare(b.medicalCategory, 'ja');
}

function getMedicalCategoryRank(value: string): number {
  if (/医療区分\s*3|区分3/.test(value)) {
    return 3;
  }
  if (/医療区分\s*2|区分2/.test(value)) {
    return 2;
  }
  if (/医療区分\s*1|区分1/.test(value)) {
    return 1;
  }
  return 0;
}

function getAdlRank(value: string): number {
  if (/高|heavy|high|ADL\s*3/i.test(value)) {
    return 3;
  }
  if (/中|middle|medium|ADL\s*2/i.test(value)) {
    return 2;
  }
  if (/低|low|ADL\s*1/i.test(value)) {
    return 1;
  }
  return 0;
}

function buildSuggestionNote(index: number, required: number, uncappedRequired: number): string {
  const base = index === 0 ? '高単価区分' : index === 1 ? '受入候補' : '補完候補';
  return required < uncappedRequired ? `${base}・空床上限内` : base;
}

function buildImprovementComment({
  monthlyRevenue,
  monthlyRevenueGap,
  monthlyProfitGap,
  vacantBeds,
  suggestions,
}: {
  monthlyRevenue: number;
  monthlyRevenueGap: number;
  monthlyProfitGap: number;
  vacantBeds: number;
  suggestions: PatientImprovementSuggestion[];
}): string {
  if (monthlyRevenueGap <= 0 && monthlyProfitGap <= 0) {
    return `現在の月間売上は ${formatCurrency(monthlyRevenue)} で、設定された月間売上予算と月間利益予算を達成しています。現状の空床数は ${vacantBeds.toFixed(
      1,
    )}床です。`;
  }

  const first = suggestions[0];
  const second = suggestions[1];
  const suggestionText = first
    ? second
      ? `${first.medicalCategory}・区分番号${first.categoryNumber}・${first.adlCategory}の患者を追加で${first.requiredAdditionalPatients}名受け入れる、または${second.medicalCategory}・区分番号${second.categoryNumber}・${second.adlCategory}の患者を${second.requiredAdditionalPatients}名受け入れる等`
      : `${first.medicalCategory}・区分番号${first.categoryNumber}・${first.adlCategory}の患者を追加で${first.requiredAdditionalPatients}名受け入れる等`
    : '空床または患者区分の条件を見直す等';

  return `現在の月間売上は ${formatCurrency(monthlyRevenue)} で、月間売上予算まで ${formatCurrency(
    monthlyRevenueGap,
  )}、月間利益予算まで ${formatCurrency(monthlyProfitGap)} 不足しています。現状の空床数は ${vacantBeds.toFixed(
    1,
  )}床です。予算達成には、${suggestionText}の構成改善が必要です。`;
}

function formatCurrency(value: number): string {
  return new Intl.NumberFormat('ja-JP', {
    style: 'currency',
    currency: 'JPY',
    maximumFractionDigits: 0,
  }).format(value);
}
