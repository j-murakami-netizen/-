'use client';

import { useEffect, useMemo, useState } from 'react';
import { fetchAllMasters } from '../lib/masterClient';
import {
  calculateDashboard,
  calculateGroupRevenue,
  calculatePersonnelCost,
  calculateRequiredStaff,
} from '../lib/calculations';
import type { AddonState, BasicCondition, CostInput, MasterLoadState, PatientGroup, StaffAssignment } from '../types/simulator';
import type { AddonMasterItem, CostTemplateMasterItem, FeeMasterItem, StaffStandardMasterItem } from '../types/master';

const defaultBasic: BasicCondition = {
  totalBeds: 80,
  occupancyRate: 0.92,
  daysPerMonth: 30,
  avgLengthOfStay: 120,
};

const defaultPatientGroups: PatientGroup[] = [
  {
    id: 'group-1',
    medicalCategory: '医療区分1',
    adlCategory: 'ADL 1',
    ratio: 0.4,
    dailyPoints: 280,
  },
  {
    id: 'group-2',
    medicalCategory: '医療区分2',
    adlCategory: 'ADL 2',
    ratio: 0.35,
    dailyPoints: 220,
  },
  {
    id: 'group-3',
    medicalCategory: '医療区分3',
    adlCategory: 'ADL 3',
    ratio: 0.25,
    dailyPoints: 180,
  },
];

const defaultStaffAssignments: StaffAssignment[] = [
  {
    id: 'staff-1',
    role: '看護師',
    standardPerPatient: 6,
    monthlySalary: 450000,
  },
  {
    id: 'staff-2',
    role: '介護職員',
    standardPerPatient: 8,
    monthlySalary: 320000,
  },
  {
    id: 'staff-3',
    role: '理学療法士',
    standardPerPatient: 30,
    monthlySalary: 420000,
  },
];

const defaultCostInput: CostInput = {
  drugs: 280000,
  materials: 180000,
  meals: 160000,
  linen: 90000,
  utilities: 130000,
  cleaning: 110000,
  equipment: 100000,
  other: 120000,
};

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
  const [masterState, setMasterState] = useState<MasterLoadState>({ status: 'idle' });
  const [feeMaster, setFeeMaster] = useState<FeeMasterItem[]>([]);
  const [addonMaster, setAddonMaster] = useState<AddonMasterItem[]>([]);
  const [staffMaster, setStaffMaster] = useState<StaffStandardMasterItem[]>([]);
  const [costMaster, setCostMaster] = useState<CostTemplateMasterItem[]>([]);

  const [basicCondition, setBasicCondition] = useState<BasicCondition>(defaultBasic);
  const [patientGroups, setPatientGroups] = useState<PatientGroup[]>(defaultPatientGroups);
  const [staffAssignments, setStaffAssignments] = useState<StaffAssignment[]>(defaultStaffAssignments);
  const [costInput, setCostInput] = useState<CostInput>(defaultCostInput);
  const [addons, setAddons] = useState<AddonState[]>([]);
  const [savedAvailable, setSavedAvailable] = useState(false);

  useEffect(() => {
    setMasterState({ status: 'loading' });

    fetchAllMasters()
      .then((data) => {
        setFeeMaster(data.feeMaster);
        setAddonMaster(data.addonMaster);
        setStaffMaster(data.staffStandardMaster);
        setCostMaster(data.costTemplateMaster);
        setAddons(
          data.addonMaster.map((item) => ({
            code: item.code,
            name: item.name,
            monthlyAmount: item.monthlyAmount,
            enabled: false,
          })),
        );
        setMasterState({ status: 'success' });
      })
      .catch((error) => {
        setMasterState({ status: 'error', errorMessage: error.message });
      });
  }, []);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setSavedAvailable(Boolean(localStorage.getItem('ryoyou-scenario')));
    }
  }, []);

  const dashboard = useMemo(
    () => calculateDashboard(basicCondition, patientGroups, staffAssignments, addons, costInput),
    [basicCondition, patientGroups, staffAssignments, addons, costInput],
  );

  const patientRows = patientGroups.map((group) => {
    const patientCount = dashboard.operatingPatients * group.ratio;
    return {
      ...group,
      patientCount,
      monthlyRevenue: calculateGroupRevenue(patientCount, group.dailyPoints, basicCondition.daysPerMonth),
    };
  });

  const staffRows = staffAssignments.map((assignment) => {
    const required = calculateRequiredStaff(dashboard.operatingPatients, assignment);
    return {
      ...assignment,
      required,
      monthlyCost: calculatePersonnelCost(required, assignment.monthlySalary),
    };
  });

  const saveScenario = () => {
    if (typeof window === 'undefined') {
      return;
    }
    const payload = {
      basicCondition,
      patientGroups,
      staffAssignments,
      costInput,
      addons,
    };
    window.localStorage.setItem('ryoyou-scenario', JSON.stringify(payload));
    setSavedAvailable(true);
  };

  const loadScenario = () => {
    if (typeof window === 'undefined') {
      return;
    }
    const saved = window.localStorage.getItem('ryoyou-scenario');
    if (!saved) {
      return;
    }
    try {
      const data = JSON.parse(saved) as {
        basicCondition: BasicCondition;
        patientGroups: PatientGroup[];
        staffAssignments: StaffAssignment[];
        costInput: CostInput;
        addons: AddonState[];
      };
      setBasicCondition(data.basicCondition);
      setPatientGroups(data.patientGroups);
      setStaffAssignments(data.staffAssignments);
      setCostInput(data.costInput);
      setAddons(data.addons);
    } catch {
      // ignore invalid saved data
    }
  };

  const updatePatientGroup = (id: string, field: keyof PatientGroup, value: string | number) => {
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
  };

  const updateStaffAssignment = (id: string, field: keyof StaffAssignment, value: string | number) => {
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
  };

  const updateCostInput = (field: keyof CostInput, value: number) => {
    setCostInput((current) => ({ ...current, [field]: Number(value) }));
  };

  const updateAddonEnabled = (code: string, enabled: boolean) => {
    setAddons((current) => current.map((addon) => (addon.code === code ? { ...addon, enabled } : addon)));
  };

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <header className="mb-10 rounded-3xl border border-slate-200 bg-white px-6 py-8 shadow-sm">
          <p className="text-sm font-semibold uppercase tracking-[.2em] text-brand-700">療養型病棟シミュレーター</p>
          <h1 className="mt-4 text-3xl font-semibold tracking-tight text-slate-900">経営・人員配置の収支シミュレーション</h1>
          <p className="mt-3 max-w-3xl text-slate-600">診療報酬、加算、人員基準をクラウドマスターから取得し、入力変更で即時計算します。</p>
          <div className="mt-5 flex flex-wrap gap-3 text-sm">
            <span className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-slate-700">マスター状態: {masterState.status === 'loading' ? '取得中…' : masterState.status === 'success' ? '取得成功' : masterState.status === 'error' ? '取得失敗' : '待機中'}</span>
            {masterState.errorMessage ? <span className="rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-rose-700">{masterState.errorMessage}</span> : null}
          </div>
        </header>

        <section className="grid gap-8 lg:grid-cols-[1.2fr_0.8fr]">
          <div className="space-y-8">
            <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="text-xl font-semibold text-slate-900">基本条件</h2>
              <div className="mt-6 grid gap-4 sm:grid-cols-2">
                {[
                  { label: '病床数', field: 'totalBeds', value: basicCondition.totalBeds, min: 0, step: 1 },
                  { label: '稼働率', field: 'occupancyRate', value: basicCondition.occupancyRate, min: 0, max: 1, step: 0.01 },
                  { label: '月日数', field: 'daysPerMonth', value: basicCondition.daysPerMonth, min: 1, step: 1 },
                  { label: '平均在院日数', field: 'avgLengthOfStay', value: basicCondition.avgLengthOfStay, min: 1, step: 1 },
                ].map((item) => (
                  <label key={item.field} className="space-y-2 text-sm text-slate-700">
                    <span className="font-medium">{item.label}</span>
                    <input
                      type={item.field === 'occupancyRate' ? 'number' : 'number'}
                      value={item.value}
                      min={item.min}
                      max={item.max}
                      step={item.step}
                      className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-slate-900 outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                      onChange={(event) => {
                        const value = Number(event.target.value);
                        setBasicCondition((current) => ({ ...current, [item.field]: value }));
                      }}
                    />
                  </label>
                ))}
              </div>
            </section>

            <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-semibold text-slate-900">患者構成</h2>
                <span className="text-sm text-slate-500">稼働患者数: {dashboard.operatingPatients.toFixed(1)}</span>
              </div>
              <div className="mt-6 overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-sm">
                  <thead className="bg-slate-50 text-left text-xs uppercase tracking-[.16em] text-slate-500">
                    <tr>
                      <th className="px-4 py-3">医療区分</th>
                      <th className="px-4 py-3">ADL区分</th>
                      <th className="px-4 py-3">患者割合</th>
                      <th className="px-4 py-3">1日点数</th>
                      <th className="px-4 py-3">患者数</th>
                      <th className="px-4 py-3">月間売上</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 bg-white">
                    {patientRows.map((row) => (
                      <tr key={row.id}>
                        <td className="px-4 py-3">
                          <input
                            className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900"
                            value={row.medicalCategory}
                            onChange={(event) => updatePatientGroup(row.id, 'medicalCategory', event.target.value)}
                          />
                        </td>
                        <td className="px-4 py-3">
                          <input
                            className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900"
                            value={row.adlCategory}
                            onChange={(event) => updatePatientGroup(row.id, 'adlCategory', event.target.value)}
                          />
                        </td>
                        <td className="px-4 py-3">
                          <input
                            type="number"
                            min={0}
                            max={1}
                            step={0.01}
                            className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900"
                            value={row.ratio}
                            onChange={(event) => updatePatientGroup(row.id, 'ratio', Number(event.target.value))}
                          />
                        </td>
                        <td className="px-4 py-3">
                          <input
                            type="number"
                            min={0}
                            step={10}
                            className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900"
                            value={row.dailyPoints}
                            onChange={(event) => updatePatientGroup(row.id, 'dailyPoints', Number(event.target.value))}
                          />
                        </td>
                        <td className="px-4 py-3">{row.patientCount.toFixed(1)}</td>
                        <td className="px-4 py-3">{toCurrency(row.monthlyRevenue)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="text-xl font-semibold text-slate-900">人員配置</h2>
              <div className="mt-6 overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-sm">
                  <thead className="bg-slate-50 text-left text-xs uppercase tracking-[.16em] text-slate-500">
                    <tr>
                      <th className="px-4 py-3">職種名</th>
                      <th className="px-4 py-3">配置基準</th>
                      <th className="px-4 py-3">月額単価</th>
                      <th className="px-4 py-3">必要人数</th>
                      <th className="px-4 py-3">月額人件費</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 bg-white">
                    {staffRows.map((row) => (
                      <tr key={row.id}>
                        <td className="px-4 py-3">
                          <input
                            className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900"
                            value={row.role}
                            onChange={(event) => updateStaffAssignment(row.id, 'role', event.target.value)}
                          />
                        </td>
                        <td className="px-4 py-3">
                          <input
                            type="number"
                            min={1}
                            step={0.1}
                            className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900"
                            value={row.standardPerPatient}
                            onChange={(event) => updateStaffAssignment(row.id, 'standardPerPatient', Number(event.target.value))}
                          />
                        </td>
                        <td className="px-4 py-3">
                          <input
                            type="number"
                            min={0}
                            step={1000}
                            className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900"
                            value={row.monthlySalary}
                            onChange={(event) => updateStaffAssignment(row.id, 'monthlySalary', Number(event.target.value))}
                          />
                        </td>
                        <td className="px-4 py-3">
                          <div className="space-y-1 text-sm text-slate-700">
                            <div>{row.required.toFixed(1)}</div>
                            <div className="text-slate-400">切り上げ: {Math.ceil(row.required)}</div>
                          </div>
                        </td>
                        <td className="px-4 py-3">{toCurrency(row.monthlyCost)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="text-xl font-semibold text-slate-900">費用入力</h2>
              <div className="mt-6 grid gap-4 sm:grid-cols-2">
                {[
                  { label: '薬剤費', field: 'drugs' },
                  { label: '医療材料費', field: 'materials' },
                  { label: '給食費', field: 'meals' },
                  { label: 'リネン費', field: 'linen' },
                  { label: '光熱費', field: 'utilities' },
                  { label: '清掃委託費', field: 'cleaning' },
                  { label: '設備リース', field: 'equipment' },
                  { label: 'その他固定費', field: 'other' },
                ].map((item) => (
                  <label key={item.field} className="space-y-2 text-sm text-slate-700">
                    <span className="font-medium">{item.label}</span>
                    <input
                      type="number"
                      min={0}
                      step={1000}
                      value={costInput[item.field as keyof CostInput]}
                      className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-slate-900 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                      onChange={(event) => updateCostInput(item.field as keyof CostInput, Number(event.target.value))}
                    />
                  </label>
                ))}
              </div>
            </section>

            <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex items-center justify-between gap-4">
                <h2 className="text-xl font-semibold text-slate-900">加算 / その他収入</h2>
                <span className="text-sm text-slate-500">マスターアイテム: {addonMaster.length}</span>
              </div>
              <div className="mt-6 space-y-3">
                {addons.map((addon) => (
                  <label key={addon.code} className="flex items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-4 text-sm text-slate-700">
                    <div>
                      <div className="font-medium text-slate-900">{addon.name}</div>
                      <div className="text-slate-500">{toCurrency(addon.monthlyAmount)}</div>
                    </div>
                    <input
                      type="checkbox"
                      checked={addon.enabled}
                      onChange={(event) => updateAddonEnabled(addon.code, event.target.checked)}
                      className="h-5 w-5 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                    />
                  </label>
                ))}
              </div>
            </section>
          </div>

          <aside className="space-y-8">
            <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="text-xl font-semibold text-slate-900">ダッシュボード</h2>
              <div className="mt-6 grid gap-4">
                {[
                  { label: '月間売上', value: toCurrency(dashboard.totalRevenue) },
                  { label: '月間費用', value: toCurrency(dashboard.totalCost) },
                  { label: '月間利益', value: toCurrency(dashboard.profit) },
                  { label: '利益率', value: toPercent(dashboard.profitMargin) },
                  { label: '稼働患者数', value: dashboard.operatingPatients.toFixed(1) },
                  { label: '患者1人1日単価', value: toCurrency(dashboard.avgDailyUnitPrice) },
                  { label: '必要職員数', value: dashboard.totalRequiredStaff.toFixed(1) },
                  { label: '人件費率', value: toPercent(dashboard.personnelCostRate) },
                  { label: '損益分岐稼働率', value: toPercent(dashboard.breakEvenOccupancyRate) },
                ].map((item) => (
                  <div key={item.label} className="rounded-3xl border border-slate-200 bg-slate-50 px-4 py-4 text-sm text-slate-700">
                    <div className="text-slate-500">{item.label}</div>
                    <div className="mt-2 text-lg font-semibold text-slate-900">{item.value}</div>
                  </div>
                ))}
              </div>
            </section>

            <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="text-xl font-semibold text-slate-900">シナリオ保存</h2>
              <p className="mt-3 text-sm leading-6 text-slate-600">入力された条件をローカルストレージに保存し、後で読み込めます。</p>
              <div className="mt-5 flex flex-wrap gap-3">
                <button
                  type="button"
                  className="rounded-2xl bg-brand-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-700"
                  onClick={saveScenario}
                >
                  保存する
                </button>
                <button
                  type="button"
                  className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 transition hover:border-slate-300"
                  onClick={loadScenario}
                  disabled={!savedAvailable}
                >
                  読み込む
                </button>
              </div>
              {!savedAvailable ? <p className="mt-3 text-sm text-slate-500">保存されたシナリオがありません。</p> : null}
            </section>
          </aside>
        </section>
      </div>
    </main>
  );
}
