import type {
  AddonState,
  BasicCondition,
  CostInput,
  DashboardValues,
  PatientGroup,
  StaffAssignment,
} from '../types/simulator';

export function calculateOperatingPatients(basic: BasicCondition): number {
  return basic.totalBeds * basic.occupancyRate;
}

export function calculateGroupCounts(operatingPatients: number, groups: PatientGroup[]): number[] {
  return groups.map((group) => operatingPatients * group.ratio);
}

export function calculateGroupRevenue(patientCount: number, dailyPoints: number, daysPerMonth: number): number {
  return patientCount * dailyPoints * 10 * daysPerMonth;
}

export function calculateTotalAddonRevenue(addons: AddonState[]): number {
  return addons.reduce((sum, addon) => sum + (addon.enabled ? addon.monthlyAmount : 0), 0);
}

export function calculateRequiredStaff(operatingPatients: number, assignment: StaffAssignment): number {
  if (assignment.standardPerPatient <= 0) {
    return 0;
  }
  return operatingPatients / assignment.standardPerPatient;
}

export function calculatePersonnelCost(requiredStaff: number, monthlySalary: number): number {
  return requiredStaff * monthlySalary;
}

export function calculateTotalFixedCost(costInput: CostInput): number {
  return (
    costInput.drugs +
    costInput.materials +
    costInput.meals +
    costInput.linen +
    costInput.utilities +
    costInput.cleaning +
    costInput.equipment +
    costInput.other
  );
}

export function calculateDashboard(
  basic: BasicCondition,
  groups: PatientGroup[],
  staffAssignments: StaffAssignment[],
  addons: AddonState[],
  costInput: CostInput,
): DashboardValues {
  const operatingPatients = calculateOperatingPatients(basic);
  const patientCounts = calculateGroupCounts(operatingPatients, groups);
  const groupRevenues = patientCounts.map((count, index) => calculateGroupRevenue(count, groups[index].dailyPoints, basic.daysPerMonth));
  const totalPatientRevenue = groupRevenues.reduce((sum, value) => sum + value, 0);
  const totalAddonRevenue = calculateTotalAddonRevenue(addons);
  const totalRevenue = totalPatientRevenue + totalAddonRevenue;
  const requiredStaffNumbers = staffAssignments.map((assignment) => calculateRequiredStaff(operatingPatients, assignment));
  const personnelCosts = requiredStaffNumbers.map((required, index) => calculatePersonnelCost(required, staffAssignments[index].monthlySalary));
  const totalPersonnelCost = personnelCosts.reduce((sum, value) => sum + value, 0);
  const totalFixedCost = calculateTotalFixedCost(costInput);
  const totalCost = totalPersonnelCost + totalFixedCost;
  const profit = totalRevenue - totalCost;
  const profitMargin = totalRevenue > 0 ? profit / totalRevenue : 0;
  const avgDailyUnitPrice = operatingPatients > 0 ? totalPatientRevenue / (operatingPatients * basic.daysPerMonth) : 0;
  const fullOccupancyRevenue = basic.totalBeds * avgDailyUnitPrice * basic.daysPerMonth;
  const breakEvenOccupancyRate = fullOccupancyRevenue > 0 ? totalCost / fullOccupancyRevenue : 0;
  const totalRequiredStaff = requiredStaffNumbers.reduce((sum, value) => sum + value, 0);
  const personnelCostRate = totalRevenue > 0 ? totalPersonnelCost / totalRevenue : 0;

  return {
    operatingPatients,
    totalPatientRevenue,
    totalAddonRevenue,
    totalRevenue,
    totalPersonnelCost,
    totalFixedCost,
    totalCost,
    profit,
    profitMargin,
    avgDailyUnitPrice,
    fullOccupancyRevenue,
    breakEvenOccupancyRate,
    totalRequiredStaff,
    personnelCostRate,
  };
}
