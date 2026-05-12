'use client';

import { useEffect, useMemo, useState } from 'react';
import { AnalysisPanel } from '../components/analysis/AnalysisPanel';
import { AuthProvider, useAuth } from '../components/auth/AuthProvider';
import { AuthScreen } from '../components/auth/AuthScreen';
import { fetchAllMasters } from '../lib/masterClient';
import {
  calculateDashboard,
  calculateGroupRevenue,
  calculatePersonnelCost,
  calculateRequiredStaff,
} from '../lib/calculations';
import { analyzeMonthlyResults, buildMonthlyResult } from '../lib/monthlyAnalysis';
import {
  deleteMonthlyResult,
  fetchMonthlyResults,
  fetchUserSettings,
  upsertMonthlyResult,
  upsertUserSettings,
} from '../lib/supabaseRepository';
import type { AddonMasterItem, CostTemplateMasterItem, FeeMasterItem, StaffStandardMasterItem } from '../types/master';
import type {
  AddonState,
  BasicCondition,
  BudgetTarget,
  ComparisonMode,
  CostInput,
  MasterLoadState,
  MonthlyResult,
  PatientGroup,
  SavedScenario,
  StaffAssignment,
} from '../types/simulator';

const emptyBasic: BasicCondition = {
  totalBeds: 0,
  occupancyRate: 0,
  daysPerMonth: 0,
  avgLengthOfStay: 0,
};

const emptyCostInput: CostInput = {
  drugs: 0,
  materials: 0,
  meals: 0,
  linen: 0,
  utilities: 0,
  cleaning: 0,
  equipment: 0,
  other: 0,
};

const defaultBudgetTarget: BudgetTarget = {
  monthlyRevenueTarget: 0,
  monthlyProfitTarget: 0,
  annualRevenueTarget: 0,
  annualProfitTarget: 0,
  periodType: 'monthly',
  targetMonth: getCurrentMonth(),
  periodStart: getCurrentMonth(),
  periodEnd: getCurrentMonth(),
  memo: '',
};

function getCurrentMonth() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

function toCurrency(value: number) {
  return new Intl.NumberFormat('ja-JP', {
    style: 'currency',
    currency: 'JPY',
    maximumFractionDigits: 0,
  }).format(value);
}

function toPercent(value: number) {
  return `${(value * 100).toFixed(1)}%`;
}

export default function HomePage() {
  return (
    <AuthProvider>
      <AuthenticatedHomePage />
    </AuthProvider>
  );
}

function AuthenticatedHomePage() {
  const { loading, user, signOut } = useAuth();

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-600">
        認証状態を確認しています...
      </main>
    );
  }

  if (!user) {
    return <AuthScreen />;
  }

  return <SimulatorApp userId={user.id} userEmail={user.email ?? ''} onSignOut={signOut} />;
}

function SimulatorApp({ userId, userEmail, onSignOut }: { userId: string; userEmail: string; onSignOut: () => Promise<void> }) {
  const [masterState, setMasterState] = useState<MasterLoadState>({ status: 'idle' });
  const [feeMaster, setFeeMaster] = useState<FeeMasterItem[]>([]);
  const [addonMaster, setAddonMaster] = useState<AddonMasterItem[]>([]);
  const [staffMaster, setStaffMaster] = useState<StaffStandardMasterItem[]>([]);
  const [costMaster, setCostMaster] = useState<CostTemplateMasterItem[]>([]);

  const [basicCondition, setBasicCondition] = useState<BasicCondition>(emptyBasic);
  const [patientGroups, setPatientGroups] = useState<PatientGroup[]>([]);
  const [staffAssignments, setStaffAssignments] = useState<StaffAssignment[]>([]);
  const [costInput, setCostInput] = useState<CostInput>(emptyCostInput);
  const [addons, setAddons] = useState<AddonState[]>([]);
  const [budgetTarget, setBudgetTarget] = useState<BudgetTarget>(defaultBudgetTarget);

  const [settingsMessage, setSettingsMessage] = useState('');
  const [settingsError, setSettingsError] = useState('');
  const [savingSettings, setSavingSettings] = useState(false);
  const [savedAvailable, setSavedAvailable] = useState(false);

  const [monthlyResults, setMonthlyResults] = useState<MonthlyResult[]>([]);
  const [monthlyTargetMonth, setMonthlyTargetMonth] = useState(getCurrentMonth());
  const [monthlyMemo, setMonthlyMemo] = useState('');
  const [comparisonMode, setComparisonMode] = useState<ComparisonMode>('previous_month');
  const [customComparisonMonth, setCustomComparisonMonth] = useState('');
  const [savingMonthly, setSavingMonthly] = useState(false);
  const [monthlyMessage, setMonthlyMessage] = useState('');
  const [monthlyError, setMonthlyError] = useState('');

  useEffect(() => {
    setMasterState({ status: 'loading' });

    fetchAllMasters()
      .then((data) => {
        setFeeMaster(data.feeMaster);
        setAddonMaster(data.addonMaster);
        setStaffMaster(data.staffStandardMaster);
        setCostMaster(data.costTemplateMaster);
        setAddons((current) =>
          current.length > 0
            ? current
            : data.addonMaster.map((item) => ({
                code: item.code,
                name: item.name,
                monthlyAmount: item.monthlyAmount,
                enabled: false,
              })),
        );
        setMasterState({ status: 'success' });
      })
      .catch((error) => {
        setMasterState({ status: 'error', errorMessage: error instanceof Error ? error.message : String(error) });
      });
  }, []);

  useEffect(() => {
    let cancelled = false;

    Promise.all([fetchUserSettings(userId), fetchMonthlyResults(userId)])
      .then(([settings, results]) => {
        if (cancelled) {
          return;
        }
        if (settings) {
          applyScenario(settings);
          setSettingsMessage('保存済み設定を自動読み込みしました。');
        }
        setMonthlyResults(results);
      })
      .catch((error) => {
        if (!cancelled) {
          setSettingsError(error instanceof Error ? error.message : 'Supabaseからの読み込みに失敗しました。');
        }
      });

    if (typeof window !== 'undefined') {
      setSavedAvailable(Boolean(window.localStorage.getItem('ryoyou-scenario')));
    }

    return () => {
      cancelled = true;
    };
  }, [userId]);

  const dashboard = useMemo(
    () => calculateDashboard(basicCondition, patientGroups, staffAssignments, addons, costInput),
    [basicCondition, patientGroups, staffAssignments, addons, costInput],
  );

  const patientRows = useMemo(
    () =>
      patientGroups.map((group) => {
        const patientCount = dashboard.operatingPatients * group.ratio;
        return {
          ...group,
          patientCount,
          monthlyRevenue: calculateGroupRevenue(patientCount, group.dailyPoints, basicCondition.daysPerMonth),
        };
      }),
    [basicCondition.daysPerMonth, dashboard.operatingPatients, patientGroups],
  );

  const staffRows = useMemo(
    () =>
      staffAssignments.map((assignment) => {
        const required = calculateRequiredStaff(dashboard.operatingPatients, assignment);
        return {
          ...assignment,
          required,
          roundedRequired: Math.ceil(required),
          monthlyCost: calculatePersonnelCost(required, assignment.monthlySalary),
        };
      }),
    [dashboard.operatingPatients, staffAssignments],
  );

  const budgetAchievementRate =
    budgetTarget.monthlyRevenueTarget > 0 ? dashboard.totalRevenue / budgetTarget.monthlyRevenueTarget : 0;
  const budgetShortfall = Math.max(0, budgetTarget.monthlyRevenueTarget - dashboard.totalRevenue);
  const vacantBeds = Math.max(0, basicCondition.totalBeds - dashboard.operatingPatients);
  const requiredAdditionalPatients =
    dashboard.avgDailyUnitPrice > 0 && basicCondition.daysPerMonth > 0
      ? Math.ceil(budgetShortfall / (dashboard.avgDailyUnitPrice * basicCondition.daysPerMonth))
      : 0;

  const monthlyAnalysis = useMemo(
    () => analyzeMonthlyResults(monthlyResults, monthlyTargetMonth, comparisonMode, customComparisonMonth),
    [comparisonMode, customComparisonMonth, monthlyResults, monthlyTargetMonth],
  );

  const scenarioPayload: SavedScenario = {
    basicCondition,
    patientGroups,
    staffAssignments,
    costInput,
    addons,
    budgetTarget,
  };

  async function saveScenario() {
    setSettingsMessage('');
    setSettingsError('');
    try {
      setSavingSettings(true);
      await upsertUserSettings(userId, scenarioPayload);
      if (typeof window !== 'undefined') {
        window.localStorage.setItem('ryoyou-scenario', JSON.stringify(scenarioPayload));
        setSavedAvailable(true);
      }
      setSettingsMessage('設定をSupabase DBへ保存しました。');
    } catch (error) {
      setSettingsError(error instanceof Error ? error.message : '設定保存に失敗しました。');
    } finally {
      setSavingSettings(false);
    }
  }

  function loadScenarioBackup() {
    if (typeof window === 'undefined') {
      return;
    }
    const saved = window.localStorage.getItem('ryoyou-scenario');
    if (!saved) {
      return;
    }
    try {
      applyScenario(JSON.parse(saved) as SavedScenario);
      setSettingsMessage('ブラウザ内バックアップを読み込みました。');
    } catch {
      setSettingsError('ブラウザ内バックアップの読み込みに失敗しました。');
    }
  }

  function applyScenario(data: SavedScenario) {
    setBasicCondition(data.basicCondition ?? emptyBasic);
    setPatientGroups(data.patientGroups ?? []);
    setStaffAssignments(data.staffAssignments ?? []);
    setCostInput(data.costInput ?? emptyCostInput);
    setAddons(data.addons ?? []);
    setBudgetTarget({
      ...defaultBudgetTarget,
      ...(data.budgetTarget ?? {}),
      periodType: data.budgetTarget?.periodType ?? 'monthly',
    });
    if (data.budgetTarget?.targetMonth) {
      setMonthlyTargetMonth(data.budgetTarget.targetMonth);
    }
  }

  async function saveMonthlyResult() {
    setMonthlyMessage('');
    setMonthlyError('');
    try {
      setSavingMonthly(true);
      const result = buildMonthlyResult({
        targetMonth: monthlyTargetMonth,
        memo: monthlyMemo,
        dashboard,
        basicCondition,
        budgetTarget,
        patientRows,
        staffRows,
        costInput,
        addons,
      });
      const saved = await upsertMonthlyResult(userId, result);
      setMonthlyResults((current) => [saved, ...current.filter((item) => item.targetMonth !== saved.targetMonth)]);
      setMonthlyMessage(`${saved.targetMonth} の月次実績を保存しました。`);
    } catch (error) {
      setMonthlyError(error instanceof Error ? error.message : '月次実績保存に失敗しました。');
    } finally {
      setSavingMonthly(false);
    }
  }

  async function removeMonthlyResult(id: string) {
    setMonthlyMessage('');
    setMonthlyError('');
    try {
      await deleteMonthlyResult(id);
      setMonthlyResults((current) => current.filter((item) => item.id !== id));
      setMonthlyMessage('月次実績を削除しました。');
    } catch (error) {
      setMonthlyError(error instanceof Error ? error.message : '月次実績削除に失敗しました。');
    }
  }

  function addPatientFromMaster(item: FeeMasterItem) {
    setPatientGroups((current) => [
      ...current,
      {
        id: `patient-${Date.now()}`,
        medicalCategory: item.name,
        adlCategory: '',
        ratio: 0,
        dailyPoints: item.dailyPoint,
      },
    ]);
  }

  function addStaffFromMaster(item: StaffStandardMasterItem) {
    setStaffAssignments((current) => [
      ...current,
      {
        id: `staff-${Date.now()}`,
        role: item.role,
        standardPerPatient: item.standardPerPatient,
        monthlySalary: item.defaultSalary,
      },
    ]);
  }

  function updatePatientGroup(id: string, field: keyof PatientGroup, value: string | number) {
    setPatientGroups((current) =>
      current.map((group) =>
        group.id === id
          ? {
              ...group,
              [field]: typeof value === 'string' ? value : Number(value),
            }
          : group,
      ),
    );
  }

  function updateStaffAssignment(id: string, field: keyof StaffAssignment, value: string | number) {
    setStaffAssignments((current) =>
      current.map((assignment) =>
        assignment.id === id
          ? {
              ...assignment,
              [field]: typeof value === 'string' ? value : Number(value),
            }
          : assignment,
      ),
    );
  }

  function updateCostInput(field: keyof CostInput, value: number) {
    setCostInput((current) => ({ ...current, [field]: Number(value) }));
  }

  function updateAddonEnabled(code: string, enabled: boolean) {
    setAddons((current) => current.map((addon) => (addon.code === code ? { ...addon, enabled } : addon)));
  }

  function updateBudgetTarget(field: keyof BudgetTarget, value: string | number) {
    setBudgetTarget((current) => ({ ...current, [field]: typeof value === 'number' ? value : value }));
    if (field === 'targetMonth' && typeof value === 'string') {
      setMonthlyTargetMonth(value);
    }
  }

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <header className="mb-8 rounded-xl border border-slate-200 bg-white px-6 py-6 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-sm font-semibold uppercase tracking-[.18em] text-brand-700">LTC Manager</p>
              <h1 className="mt-3 text-3xl font-semibold tracking-tight text-slate-900">療養病棟 経営・人員配置シミュレーター</h1>
              <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">
                Supabase Authでユーザー別に設定と月次実績を保存し、比較分析とPDCAを確認できます。
              </p>
            </div>
            <div className="flex flex-col items-end gap-2 text-sm">
              <span className="text-slate-500">{userEmail}</span>
              <button type="button" className="rounded-md border border-slate-300 px-3 py-2 font-semibold text-slate-700" onClick={onSignOut}>
                ログアウト
              </button>
            </div>
          </div>
          <div className="mt-5 flex flex-wrap gap-3 text-sm">
            <span className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-slate-700">
              マスター状態: {masterState.status === 'loading' ? '取得中...' : masterState.status === 'success' ? '取得成功' : masterState.status === 'error' ? '取得失敗' : '待機中'}
            </span>
            {masterState.errorMessage ? <span className="rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-rose-700">{masterState.errorMessage}</span> : null}
            {settingsMessage ? <span className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-emerald-700">{settingsMessage}</span> : null}
            {settingsError ? <span className="rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-rose-700">{settingsError}</span> : null}
          </div>
        </header>

        <section className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
          <div className="space-y-6">
            <InputCard title="基本条件">
              <div className="grid gap-4 sm:grid-cols-2">
                <NumberInput label="病床数" value={basicCondition.totalBeds} onChange={(value) => setBasicCondition((current) => ({ ...current, totalBeds: value }))} />
                <NumberInput label="稼働率" value={basicCondition.occupancyRate} step={0.01} onChange={(value) => setBasicCondition((current) => ({ ...current, occupancyRate: value }))} />
                <NumberInput label="月日数" value={basicCondition.daysPerMonth} onChange={(value) => setBasicCondition((current) => ({ ...current, daysPerMonth: value }))} />
                <NumberInput label="平均在院日数" value={basicCondition.avgLengthOfStay} onChange={(value) => setBasicCondition((current) => ({ ...current, avgLengthOfStay: value }))} />
              </div>
            </InputCard>

            <InputCard title="予算入力">
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="space-y-2 text-sm text-slate-700">
                  <span className="font-medium">予算期間</span>
                  <select
                    value={budgetTarget.periodType}
                    className="w-full rounded-md border border-slate-300 px-3 py-2.5 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                    onChange={(event) => updateBudgetTarget('periodType', event.target.value as BudgetTarget['periodType'])}
                  >
                    <option value="monthly">月次</option>
                    <option value="quarterly">四半期</option>
                    <option value="half_year">半期</option>
                    <option value="annual">年度</option>
                    <option value="custom">任意期間</option>
                  </select>
                </label>
                <label className="space-y-2 text-sm text-slate-700">
                  <span className="font-medium">対象月</span>
                  <input
                    type="month"
                    value={budgetTarget.targetMonth ?? ''}
                    className="w-full rounded-md border border-slate-300 px-3 py-2.5 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                    onChange={(event) => updateBudgetTarget('targetMonth', event.target.value)}
                  />
                </label>
                <label className="space-y-2 text-sm text-slate-700">
                  <span className="font-medium">期間開始</span>
                  <input
                    type="month"
                    value={budgetTarget.periodStart ?? ''}
                    className="w-full rounded-md border border-slate-300 px-3 py-2.5 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                    onChange={(event) => updateBudgetTarget('periodStart', event.target.value)}
                  />
                </label>
                <label className="space-y-2 text-sm text-slate-700">
                  <span className="font-medium">期間終了</span>
                  <input
                    type="month"
                    value={budgetTarget.periodEnd ?? ''}
                    className="w-full rounded-md border border-slate-300 px-3 py-2.5 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                    onChange={(event) => updateBudgetTarget('periodEnd', event.target.value)}
                  />
                </label>
                <NumberInput label="月間目標売上" value={budgetTarget.monthlyRevenueTarget} onChange={(value) => updateBudgetTarget('monthlyRevenueTarget', value)} />
                <NumberInput label="月間目標利益" value={budgetTarget.monthlyProfitTarget} onChange={(value) => updateBudgetTarget('monthlyProfitTarget', value)} />
                <NumberInput label="年間目標売上" value={budgetTarget.annualRevenueTarget} onChange={(value) => updateBudgetTarget('annualRevenueTarget', value)} />
                <NumberInput label="年間目標利益" value={budgetTarget.annualProfitTarget} onChange={(value) => updateBudgetTarget('annualProfitTarget', value)} />
              </div>
              <label className="mt-4 block space-y-2 text-sm text-slate-700">
                <span className="font-medium">予算メモ</span>
                <textarea
                  value={budgetTarget.memo ?? ''}
                  rows={3}
                  className="w-full rounded-md border border-slate-300 px-3 py-2.5 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                  onChange={(event) => updateBudgetTarget('memo', event.target.value)}
                />
              </label>
            </InputCard>

            <InputCard title="患者構成">
              <MasterButtons items={feeMaster} label={(item) => item.name} onAdd={addPatientFromMaster} />
              <div className="mt-4 overflow-x-auto">
                <table className="min-w-[760px] divide-y divide-slate-200 text-sm">
                  <thead className="bg-slate-50 text-left text-xs font-semibold text-slate-500">
                    <tr>
                      <th className="px-3 py-3">医療区分</th>
                      <th className="px-3 py-3">ADL区分</th>
                      <th className="px-3 py-3 text-right">患者割合</th>
                      <th className="px-3 py-3 text-right">1日点数</th>
                      <th className="px-3 py-3 text-right">患者数</th>
                      <th className="px-3 py-3 text-right">月間売上</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 bg-white">
                    {patientRows.map((row) => (
                      <tr key={row.id}>
                        <td className="px-3 py-3"><TextInput value={row.medicalCategory} onChange={(value) => updatePatientGroup(row.id, 'medicalCategory', value)} /></td>
                        <td className="px-3 py-3"><TextInput value={row.adlCategory} onChange={(value) => updatePatientGroup(row.id, 'adlCategory', value)} /></td>
                        <td className="px-3 py-3"><NumberCell value={row.ratio} step={0.01} onChange={(value) => updatePatientGroup(row.id, 'ratio', value)} /></td>
                        <td className="px-3 py-3"><NumberCell value={row.dailyPoints} onChange={(value) => updatePatientGroup(row.id, 'dailyPoints', value)} /></td>
                        <td className="px-3 py-3 text-right tabular-nums">{row.patientCount.toFixed(1)}</td>
                        <td className="px-3 py-3 text-right tabular-nums">{toCurrency(row.monthlyRevenue)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </InputCard>

            <InputCard title="人員配置">
              <MasterButtons items={staffMaster} label={(item) => item.role} onAdd={addStaffFromMaster} />
              <div className="mt-4 overflow-x-auto">
                <table className="min-w-[760px] divide-y divide-slate-200 text-sm">
                  <thead className="bg-slate-50 text-left text-xs font-semibold text-slate-500">
                    <tr>
                      <th className="px-3 py-3">職種名</th>
                      <th className="px-3 py-3 text-right">配置基準</th>
                      <th className="px-3 py-3 text-right">月額単価</th>
                      <th className="px-3 py-3 text-right">必要人数</th>
                      <th className="px-3 py-3 text-right">月額人件費</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 bg-white">
                    {staffRows.map((row) => (
                      <tr key={row.id}>
                        <td className="px-3 py-3"><TextInput value={row.role} onChange={(value) => updateStaffAssignment(row.id, 'role', value)} /></td>
                        <td className="px-3 py-3"><NumberCell value={row.standardPerPatient} step={0.1} onChange={(value) => updateStaffAssignment(row.id, 'standardPerPatient', value)} /></td>
                        <td className="px-3 py-3"><NumberCell value={row.monthlySalary} onChange={(value) => updateStaffAssignment(row.id, 'monthlySalary', value)} /></td>
                        <td className="px-3 py-3 text-right tabular-nums">{row.required.toFixed(1)} / {row.roundedRequired}</td>
                        <td className="px-3 py-3 text-right tabular-nums">{toCurrency(row.monthlyCost)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </InputCard>

            <InputCard title="費用入力">
              <div className="grid gap-4 sm:grid-cols-2">
                {[
                  ['薬剤費', 'drugs'],
                  ['医療材料費', 'materials'],
                  ['給食費', 'meals'],
                  ['リネン費', 'linen'],
                  ['光熱費', 'utilities'],
                  ['清掃委託費', 'cleaning'],
                  ['設備リース', 'equipment'],
                  ['その他固定費', 'other'],
                ].map(([label, field]) => (
                  <NumberInput key={field} label={label} value={costInput[field as keyof CostInput]} onChange={(value) => updateCostInput(field as keyof CostInput, value)} />
                ))}
              </div>
              {costMaster.length > 0 ? <p className="mt-3 text-xs text-slate-500">費用テンプレートマスター取得済み: {costMaster.length}件</p> : null}
            </InputCard>

            <InputCard title="加算 / その他収入">
              <div className="grid gap-3 sm:grid-cols-2">
                {addons.map((addon) => (
                  <label key={addon.code} className="flex items-center justify-between gap-4 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
                    <span>
                      <span className="block font-medium text-slate-900">{addon.name}</span>
                      <span className="text-slate-500">{toCurrency(addon.monthlyAmount)}</span>
                    </span>
                    <input
                      type="checkbox"
                      checked={addon.enabled}
                      className="h-5 w-5 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                      onChange={(event) => updateAddonEnabled(addon.code, event.target.checked)}
                    />
                  </label>
                ))}
              </div>
              {addonMaster.length === 0 ? <p className="text-sm text-slate-500">加算マスターが未取得です。</p> : null}
            </InputCard>

            <AnalysisPanel
              targetMonth={monthlyTargetMonth}
              memo={monthlyMemo}
              results={monthlyResults}
              analysis={monthlyAnalysis}
              comparisonMode={comparisonMode}
              customComparisonMonth={customComparisonMonth}
              saving={savingMonthly}
              message={monthlyMessage}
              errorMessage={monthlyError}
              onTargetMonthChange={setMonthlyTargetMonth}
              onMemoChange={setMonthlyMemo}
              onComparisonModeChange={setComparisonMode}
              onCustomComparisonMonthChange={setCustomComparisonMonth}
              onSaveMonthlyResult={saveMonthlyResult}
              onDeleteMonthlyResult={removeMonthlyResult}
            />
          </div>

          <aside className="space-y-6">
            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="text-lg font-semibold text-slate-900">ダッシュボード</h2>
              <div className="mt-5 grid gap-3">
                {[
                  { label: '月間売上', value: toCurrency(dashboard.totalRevenue) },
                  { label: '月間費用', value: toCurrency(dashboard.totalCost) },
                  { label: '月間利益', value: toCurrency(dashboard.profit) },
                  { label: '利益率', value: toPercent(dashboard.profitMargin) },
                  { label: '予算達成率', value: toPercent(budgetAchievementRate) },
                  { label: '予算不足額', value: toCurrency(budgetShortfall) },
                  { label: '稼働患者数', value: `${dashboard.operatingPatients.toFixed(1)}人` },
                  { label: '空床数', value: `${vacantBeds.toFixed(1)}床` },
                  { label: '必要追加患者数', value: `${requiredAdditionalPatients}人` },
                  { label: '患者1人1日単価', value: toCurrency(dashboard.avgDailyUnitPrice) },
                  { label: '必要職員数', value: dashboard.totalRequiredStaff.toFixed(1) },
                  { label: '人件費率', value: toPercent(dashboard.personnelCostRate) },
                  { label: '損益分岐稼働率', value: toPercent(dashboard.breakEvenOccupancyRate) },
                ].map((item) => (
                  <div key={item.label} className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
                    <div className="text-slate-500">{item.label}</div>
                    <div className="mt-1 text-lg font-semibold text-slate-900">{item.value}</div>
                  </div>
                ))}
              </div>
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="text-lg font-semibold text-slate-900">設定保存</h2>
              <p className="mt-2 text-sm leading-6 text-slate-600">入力値をSupabase DBへ保存します。ブラウザ内保存はバックアップ用途のみです。</p>
              <div className="mt-4 flex flex-wrap gap-3">
                <button
                  type="button"
                  disabled={savingSettings}
                  className="rounded-md bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-700 disabled:opacity-50"
                  onClick={saveScenario}
                >
                  {savingSettings ? '保存中...' : '設定保存'}
                </button>
                <button
                  type="button"
                  className="rounded-md border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:border-slate-400 disabled:opacity-40"
                  onClick={loadScenarioBackup}
                  disabled={!savedAvailable}
                >
                  バックアップ読込
                </button>
              </div>
            </section>
          </aside>
        </section>
      </div>
    </main>
  );
}

function InputCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <h2 className="text-lg font-semibold text-slate-900">{title}</h2>
      <div className="mt-5">{children}</div>
    </section>
  );
}

function NumberInput({ label, value, step = 1, onChange }: { label: string; value: number; step?: number; onChange: (value: number) => void }) {
  return (
    <label className="space-y-2 text-sm text-slate-700">
      <span className="font-medium">{label}</span>
      <input
        type="number"
        value={value}
        min={0}
        step={step}
        className="w-full rounded-md border border-slate-300 px-3 py-2.5 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </label>
  );
}

function TextInput({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <input
      value={value}
      className="w-full min-w-[140px] rounded-md border border-slate-300 px-3 py-2 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
      onChange={(event) => onChange(event.target.value)}
    />
  );
}

function NumberCell({ value, step = 1, onChange }: { value: number; step?: number; onChange: (value: number) => void }) {
  return (
    <input
      type="number"
      value={value}
      min={0}
      step={step}
      className="w-full min-w-[110px] rounded-md border border-slate-300 px-3 py-2 text-right outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
      onChange={(event) => onChange(Number(event.target.value))}
    />
  );
}

function MasterButtons<T extends { code: string }>({
  items,
  label,
  onAdd,
}: {
  items: T[];
  label: (item: T) => string;
  onAdd: (item: T) => void;
}) {
  if (items.length === 0) {
    return <p className="text-sm text-slate-500">マスターが未取得です。</p>;
  }

  return (
    <div className="flex flex-wrap gap-2">
      {items.map((item) => (
        <button
          key={item.code}
          type="button"
          className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-brand-400 hover:text-brand-700"
          onClick={() => onAdd(item)}
        >
          {label(item)}を追加
        </button>
      ))}
    </div>
  );
}
