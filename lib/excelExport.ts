import * as XLSX from 'xlsx';
import { getCategoryNumber } from './gapAnalysis';
import type { ReportData, ReportDocumentType, ReportExportOptions } from '../types/simulator';

const EXCEL_MIME_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export function exportReportToExcel(reportData: ReportData, options: ReportExportOptions): Blob {
  const workbook = XLSX.utils.book_new();
  const documentType = options.documentType;

  appendSheet(workbook, 'サマリー', buildSummaryRows(reportData));

  if (includesDocument(documentType, 'current')) {
    appendSheet(workbook, '患者構成', buildPatientRows(reportData));
    appendSheet(workbook, '収支分析', buildRevenueRows(reportData));
    appendSheet(workbook, '人員配置', buildStaffRows(reportData));
    appendSheet(workbook, '円グラフ分析', buildPieChartRows(reportData));
  }

  if (includesDocument(documentType, 'budget')) {
    appendSheet(workbook, '予算比較', buildBudgetRows(reportData));
  }

  if (includesDocument(documentType, 'improvement')) {
    appendSheet(workbook, '改善提案', buildImprovementRows(reportData));
  }

  const arrayBuffer = XLSX.write(workbook, {
    bookType: 'xlsx',
    type: 'array',
  }) as ArrayBuffer;

  return new Blob([arrayBuffer], { type: EXCEL_MIME_TYPE });
}

export function getExcelMimeType(): string {
  return EXCEL_MIME_TYPE;
}

function appendSheet(workbook: XLSX.WorkBook, sheetName: string, rows: Array<Array<string | number>>): void {
  const worksheet = XLSX.utils.aoa_to_sheet(rows);
  worksheet['!cols'] = rows[0]?.map((_, columnIndex) => ({
    wch: Math.max(14, ...rows.map((row) => String(row[columnIndex] ?? '').length + 2)),
  }));
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName);
}

function buildSummaryRows(reportData: ReportData): Array<Array<string | number>> {
  return [
    ['資料名', reportData.title],
    ['出力日時', formatDateTime(reportData.generatedAt)],
    ['予算対象月', reportData.budgetTarget.targetMonth ?? ''],
    ['病棟入院料区分', reportData.setupCondition.admissionType],
    ['点数区分', reportData.setupCondition.useLifeCare ? '生活療養点数' : '通常点数'],
    [],
    ['項目', '値'],
    ['病床数', reportData.basicCondition.totalBeds],
    ['稼働率', getReportOccupancyRate(reportData)],
    ['稼働患者数', reportData.dashboard.operatingPatients],
    ['月日数', reportData.basicCondition.daysPerMonth],
    ['平均在院日数', reportData.basicCondition.avgLengthOfStay],
    ['月間売上', reportData.dashboard.totalRevenue],
    ['月間費用', reportData.dashboard.totalCost],
    ['月間利益', reportData.dashboard.profit],
    ['利益率', reportData.dashboard.profitMargin],
    ['人件費率', reportData.dashboard.personnelCostRate],
    ['患者1人1日単価', reportData.dashboard.avgDailyUnitPrice],
    ['損益分岐稼働率', reportData.dashboard.breakEvenOccupancyRate],
    ['空床数', reportData.gapAnalysis.vacantBeds],
  ];
}

function buildPatientRows(reportData: ReportData): Array<Array<string | number>> {
  return [
    ['医療区分', '区分番号', 'ADL区分', '患者数', '構成比', '1日点数', '月間売上'],
    ...reportData.patientRows.map((row) => [
      row.medicalCategory,
      getCategoryNumber(row),
      row.adlCategory,
      row.patientCount,
      row.ratio,
      row.dailyPoints,
      row.monthlyRevenue,
    ]),
  ];
}

function buildRevenueRows(reportData: ReportData): Array<Array<string | number>> {
  const enabledAddons = reportData.addons.filter((addon) => addon.enabled);

  return [
    ['項目', '金額'],
    ['患者区分売上', reportData.dashboard.totalPatientRevenue],
    ['加算売上', reportData.dashboard.totalAddonRevenue],
    ['総売上', reportData.dashboard.totalRevenue],
    ['人件費', reportData.dashboard.totalPersonnelCost],
    ['変動費', reportData.dashboard.totalVariableCost],
    ['固定費', reportData.dashboard.totalFixedCost],
    ['総費用', reportData.dashboard.totalCost],
    ['利益', reportData.dashboard.profit],
    [],
    ['選択加算', '点数', '算定単位'],
    ...enabledAddons.map((addon) => [addon.name, addon.points, addon.unit === 'patient_day' ? '患者日' : '回']),
  ];
}

function buildStaffRows(reportData: ReportData): Array<Array<string | number>> {
  return [
    ['職種名', '配置基準', '算定基礎', '月額単価', '必要人数', '切り上げ人数', '月額人件費'],
    ...reportData.staffRows.map((row) => [
      row.role,
      row.standardPerPatient,
      row.calculationBasis === 'totalBeds' ? '病床数' : '稼働患者数',
      row.monthlySalary,
      row.required,
      row.roundedRequired,
      row.monthlyCost,
    ]),
  ];
}

function buildPieChartRows(reportData: ReportData): Array<Array<string | number>> {
  const groups = [
    reportData.pieChartAnalysis.revenueComposition,
    reportData.pieChartAnalysis.costComposition,
    reportData.pieChartAnalysis.patientComposition,
  ];
  const rows: Array<Array<string | number>> = [
    ['円グラフ分析'],
    ['Excelでは円グラフ作成用の構成データとして出力します。必要に応じてこの表からグラフを挿入してください。'],
  ];

  groups.forEach((group) => {
    rows.push([], [group.title], ['分析コメント', group.insight], ['項目', '値', '構成比']);
    if (group.segments.length === 0) {
      rows.push(['入力なし', 0, 0]);
      return;
    }

    group.segments.forEach((segment) => {
      rows.push([segment.label, segment.value, segment.ratio]);
    });
  });

  return rows;
}

function buildBudgetRows(reportData: ReportData): Array<Array<string | number>> {
  return [
    ['予算対象月', reportData.budgetTarget.targetMonth ?? ''],
    ['予算メモ', reportData.budgetTarget.memo ?? ''],
    [],
    ['項目', '現状', '予算', '差額', '達成率'],
    ...reportData.budgetComparison.map((row) => [
      row.item,
      row.current,
      row.target,
      row.difference,
      row.achievementRate,
    ]),
    [],
    ['月間売上予算まであと', reportData.gapAnalysis.monthlyRevenueGap],
    ['月間利益予算まであと', reportData.gapAnalysis.monthlyProfitGap],
  ];
}

function buildImprovementRows(reportData: ReportData): Array<Array<string | number>> {
  return [
    ['改善提案コメント'],
    [reportData.gapAnalysis.improvementComment],
    [],
    ['優先順位', '医療区分', '区分番号', 'ADL区分', '必要追加人数', '想定増収', '備考'],
    ...reportData.gapAnalysis.suggestions.map((suggestion) => [
      suggestion.priority,
      suggestion.medicalCategory,
      suggestion.categoryNumber,
      suggestion.adlCategory,
      suggestion.requiredAdditionalPatients,
      suggestion.expectedRevenueIncrease,
      suggestion.note,
    ]),
  ];
}

function includesDocument(documentType: ReportDocumentType, target: Exclude<ReportDocumentType, 'all'>): boolean {
  return documentType === 'all' || documentType === target;
}

function formatDateTime(value: string): string {
  return new Intl.DateTimeFormat('ja-JP', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value));
}

function getReportOccupancyRate(reportData: ReportData): number {
  return reportData.basicCondition.totalBeds > 0
    ? reportData.dashboard.operatingPatients / reportData.basicCondition.totalBeds
    : 0;
}
