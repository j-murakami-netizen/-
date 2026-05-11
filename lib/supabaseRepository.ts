import { getSupabaseClient } from './supabaseClient';
import type { MonthlyResult, SavedScenario } from '../types/simulator';

type MonthlyResultRow = {
  id?: string;
  user_id?: string;
  target_month: string;
  revenue: number;
  cost: number;
  profit: number;
  profit_margin: number;
  budget_achievement_rate: number;
  budget_shortfall: number;
  vacant_beds: number;
  required_additional_patients: number;
  active_patients: number;
  daily_revenue_per_patient: number;
  required_staff_count: number;
  labor_cost_ratio: number;
  break_even_occupancy_rate: number;
  patient_mix_json: MonthlyResult['patientMixJson'];
  staffing_json: MonthlyResult['staffingJson'];
  cost_detail_json: MonthlyResult['costDetailJson'];
  addon_json: MonthlyResult['addonJson'];
  memo?: string;
  created_at?: string;
  updated_at?: string;
};

export async function fetchUserSettings(userId: string): Promise<SavedScenario | undefined> {
  const { data, error } = await getSupabaseClient()
    .from('user_settings')
    .select('settings_json')
    .eq('user_id', userId)
    .maybeSingle();

  if (error) {
    throw error;
  }

  return data?.settings_json as SavedScenario | undefined;
}

export async function upsertUserSettings(userId: string, settings: SavedScenario): Promise<void> {
  const { error } = await getSupabaseClient().from('user_settings').upsert(
    {
      user_id: userId,
      settings_json: settings,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id' },
  );

  if (error) {
    throw error;
  }
}

export async function fetchMonthlyResults(userId: string): Promise<MonthlyResult[]> {
  const { data, error } = await getSupabaseClient()
    .from('monthly_results')
    .select('*')
    .eq('user_id', userId)
    .order('target_month', { ascending: false });

  if (error) {
    throw error;
  }

  return (data ?? []).map(fromMonthlyResultRow);
}

export async function upsertMonthlyResult(userId: string, result: MonthlyResult): Promise<MonthlyResult> {
  const { data, error } = await getSupabaseClient()
    .from('monthly_results')
    .upsert(toMonthlyResultRow(userId, result), { onConflict: 'user_id,target_month' })
    .select('*')
    .single();

  if (error) {
    throw error;
  }

  return fromMonthlyResultRow(data);
}

export async function deleteMonthlyResult(id: string): Promise<void> {
  const { error } = await getSupabaseClient().from('monthly_results').delete().eq('id', id);

  if (error) {
    throw error;
  }
}

function toMonthlyResultRow(userId: string, result: MonthlyResult): MonthlyResultRow {
  return {
    id: result.id,
    user_id: userId,
    target_month: result.targetMonth,
    revenue: result.revenue,
    cost: result.cost,
    profit: result.profit,
    profit_margin: result.profitMargin,
    budget_achievement_rate: result.budgetAchievementRate,
    budget_shortfall: result.budgetShortfall,
    vacant_beds: result.vacantBeds,
    required_additional_patients: result.requiredAdditionalPatients,
    active_patients: result.activePatients,
    daily_revenue_per_patient: result.dailyRevenuePerPatient,
    required_staff_count: result.requiredStaffCount,
    labor_cost_ratio: result.laborCostRatio,
    break_even_occupancy_rate: result.breakEvenOccupancyRate,
    patient_mix_json: result.patientMixJson,
    staffing_json: result.staffingJson,
    cost_detail_json: result.costDetailJson,
    addon_json: result.addonJson,
    memo: result.memo,
    updated_at: new Date().toISOString(),
  };
}

function fromMonthlyResultRow(row: MonthlyResultRow): MonthlyResult {
  return {
    id: row.id,
    userId: row.user_id,
    targetMonth: row.target_month,
    revenue: row.revenue,
    cost: row.cost,
    profit: row.profit,
    profitMargin: row.profit_margin,
    budgetAchievementRate: row.budget_achievement_rate,
    budgetShortfall: row.budget_shortfall,
    vacantBeds: row.vacant_beds,
    requiredAdditionalPatients: row.required_additional_patients,
    activePatients: row.active_patients,
    dailyRevenuePerPatient: row.daily_revenue_per_patient,
    requiredStaffCount: row.required_staff_count,
    laborCostRatio: row.labor_cost_ratio,
    breakEvenOccupancyRate: row.break_even_occupancy_rate,
    patientMixJson: row.patient_mix_json ?? [],
    staffingJson: row.staffing_json ?? [],
    costDetailJson: row.cost_detail_json,
    addonJson: row.addon_json ?? [],
    memo: row.memo,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}
