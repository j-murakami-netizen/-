export type BasicCondition = {
  totalBeds: number;
  occupancyRate: number;
  daysPerMonth: number;
  avgLengthOfStay: number;
};

export type PatientGroup = {
  id: string;
  medicalCategory: string;
  adlCategory: string;
  ratio: number;
  dailyPoints: number;
};

export type StaffAssignment = {
  id: string;
  role: string;
  standardPerPatient: number;
  monthlySalary: number;
};

export type CostInput = {
  drugs: number;
  materials: number;
  meals: number;
  linen: number;
  utilities: number;
  cleaning: number;
  equipment: number;
  other: number;
};

export type AddonState = {
  code: string;
  name: string;
  monthlyAmount: number;
  enabled: boolean;
};

export type BudgetTarget = {
  monthlyRevenueTarget: number;
  monthlyProfitTarget: number;
  annualRevenueTarget: number;
  annualProfitTarget: number;
  periodType: 'monthly' | 'quarterly' | 'half_year' | 'annual' | 'custom';
  targetMonth?: string;
  periodStart?: string;
  periodEnd?: string;
  memo?: string;
};

export type SavedScenario = {
  basicCondition: BasicCondition;
  patientGroups: PatientGroup[];
  staffAssignments: StaffAssignment[];
  costInput: CostInput;
  addons: AddonState[];
  budgetTarget: BudgetTarget;
};

export type MasterStatus = 'idle' | 'loading' | 'success' | 'error';

export type MasterLoadState = {
  status: MasterStatus;
  errorMessage?: string;
};

export type DashboardValues = {
  operatingPatients: number;
  totalPatientRevenue: number;
  totalAddonRevenue: number;
  totalRevenue: number;
  totalPersonnelCost: number;
  totalFixedCost: number;
  totalCost: number;
  profit: number;
  profitMargin: number;
  avgDailyUnitPrice: number;
  fullOccupancyRevenue: number;
  breakEvenOccupancyRate: number;
  totalRequiredStaff: number;
  personnelCostRate: number;
};

export type PatientGroupCalculation = PatientGroup & {
  patientCount: number;
  monthlyRevenue: number;
};

export type StaffAssignmentCalculation = StaffAssignment & {
  required: number;
  roundedRequired: number;
  monthlyCost: number;
};

export type MonthlyResult = {
  id?: string;
  userId?: string;
  targetMonth: string;
  budgetPeriodType: BudgetTarget['periodType'];
  budgetPeriodStart?: string;
  budgetPeriodEnd?: string;
  revenue: number;
  cost: number;
  profit: number;
  profitMargin: number;
  budgetAchievementRate: number;
  budgetShortfall: number;
  vacantBeds: number;
  requiredAdditionalPatients: number;
  activePatients: number;
  dailyRevenuePerPatient: number;
  requiredStaffCount: number;
  laborCostRatio: number;
  breakEvenOccupancyRate: number;
  patientMixJson: PatientGroupCalculation[];
  staffingJson: StaffAssignmentCalculation[];
  costDetailJson: CostInput;
  addonJson: AddonState[];
  memo?: string;
  createdAt?: string;
  updatedAt?: string;
};

export type ComparisonMode = 'previous_month' | 'three_months' | 'previous_year' | 'custom';

export type ComparisonMetric = {
  key: keyof Pick<
    MonthlyResult,
    | 'revenue'
    | 'cost'
    | 'profit'
    | 'profitMargin'
    | 'budgetAchievementRate'
    | 'activePatients'
    | 'vacantBeds'
    | 'laborCostRatio'
    | 'dailyRevenuePerPatient'
  >;
  label: string;
  current: number;
  comparison: number;
  difference: number;
  changeRate: number;
  unit: 'currency' | 'percent' | 'patients' | 'beds' | 'number';
  favorableDirection: 'increase' | 'decrease';
};

export type AnalysisReview = {
  summary: string;
  strengths: string[];
  risks: string[];
  actions: string[];
  pdca: {
    plan: string[];
    do: string[];
    check: string[];
    act: string[];
  };
};

export type MonthlyComparisonAnalysis = {
  current?: MonthlyResult;
  comparison?: MonthlyResult;
  mode: ComparisonMode;
  metrics: ComparisonMetric[];
  review: AnalysisReview;
  trend: MonthlyResult[];
};
