import type {
  AddonState,
  BasicCondition,
  BudgetComparison,
  BudgetTarget,
  CostInput,
  DashboardValues,
  GapAnalysisResult,
  PatientGroupCalculation,
  ReportData,
  SetupCondition,
  StaffAssignmentCalculation,
} from '../types/simulator';
import { buildPieChartAnalysis } from './chartAnalysis';

type BuildReportDataInput = {
  basicCondition: BasicCondition;
  setupCondition: SetupCondition;
  dashboard: DashboardValues;
  patientRows: PatientGroupCalculation[];
  staffRows: StaffAssignmentCalculation[];
  costInput: CostInput;
  addons: AddonState[];
  budgetTarget: BudgetTarget;
  budgetComparison: BudgetComparison[];
  gapAnalysis: GapAnalysisResult;
};

export function buildReportData({
  basicCondition,
  setupCondition,
  dashboard,
  patientRows,
  staffRows,
  costInput,
  addons,
  budgetTarget,
  budgetComparison,
  gapAnalysis,
}: BuildReportDataInput): ReportData {
  return {
    title: 'LTC Manager 療養病棟シミュレーション資料',
    generatedAt: new Date().toISOString(),
    basicCondition,
    setupCondition,
    dashboard,
    patientRows,
    staffRows,
    costInput,
    addons,
    budgetTarget,
    budgetComparison,
    gapAnalysis,
    pieChartAnalysis: buildPieChartAnalysis(dashboard, patientRows),
  };
}
