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