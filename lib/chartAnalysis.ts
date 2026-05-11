import { getCategoryNumber } from './gapAnalysis';
import type {
  DashboardValues,
  PatientGroupCalculation,
  PieChartAnalysis,
  PieChartGroup,
  PieChartSegment,
} from '../types/simulator';

const CHART_COLORS = ['#2563eb', '#0f766e', '#7c3aed', '#ea580c', '#dc2626', '#0891b2', '#65a30d', '#64748b'];

export function buildPieChartAnalysis(
  dashboard: DashboardValues,
  patientRows: PatientGroupCalculation[],
): PieChartAnalysis {
  return {
    revenueComposition: buildGroup(
      '売上構成',
      '円',
      [
        { label: '患者区分売上', value: dashboard.totalPatientRevenue },
        { label: '加算売上', value: dashboard.totalAddonRevenue },
      ],
      '売上構成は患者区分売上と加算売上の比率を確認します。',
    ),
    costComposition: buildGroup(
      '費用構成',
      '円',
      [
        { label: '人件費', value: dashboard.totalPersonnelCost },
        { label: '変動費', value: dashboard.totalVariableCost },
        { label: '固定費', value: dashboard.totalFixedCost },
      ],
      '費用構成は人件費、変動費、固定費の偏りを確認します。',
    ),
    patientComposition: buildGroup(
      '患者構成',
      '人',
      patientRows.map((row) => ({
        label: `${row.medicalCategory} / 区分番号${getCategoryNumber(row)} / ${row.adlCategory}`,
        value: row.patientCount,
      })),
      '患者構成は医療区分、区分番号、ADL区分の組み合わせ別に確認します。',
      6,
    ),
  };
}

function buildGroup(
  title: string,
  unitLabel: string,
  values: Array<{ label: string; value: number }>,
  fallbackInsight: string,
  maxSegments = 8,
): PieChartGroup {
  const positiveValues = values
    .filter((item) => item.value > 0)
    .sort((a, b) => b.value - a.value);
  const displayValues = compactValues(positiveValues, maxSegments);
  const total = displayValues.reduce((sum, item) => sum + item.value, 0);
  const segments: PieChartSegment[] =
    total > 0
      ? displayValues.map((item, index) => ({
          label: item.label,
          value: item.value,
          ratio: item.value / total,
          color: CHART_COLORS[index % CHART_COLORS.length],
        }))
      : [];
  const topSegment = segments[0];
  const insight = topSegment
    ? `${title}では「${topSegment.label}」が最大で、構成比は${formatPercent(topSegment.ratio)}です。`
    : `${title}は入力値が0のため、円グラフ分析は未作成です。`;

  return {
    title,
    unitLabel,
    total,
    segments,
    insight: topSegment ? insight : fallbackInsight,
  };
}

function compactValues(values: Array<{ label: string; value: number }>, maxSegments: number) {
  if (values.length <= maxSegments) {
    return values;
  }

  const visible = values.slice(0, maxSegments - 1);
  const otherTotal = values.slice(maxSegments - 1).reduce((sum, item) => sum + item.value, 0);
  return [...visible, { label: 'その他', value: otherTotal }];
}

function formatPercent(value: number): string {
  return `${(value * 100).toFixed(1)}%`;
}
