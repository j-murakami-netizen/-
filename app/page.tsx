'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { AnalysisPanel } from '../components/analysis/AnalysisPanel';
import { AuthProvider, useAuth } from '../components/auth/AuthProvider';
import { AuthScreen } from '../components/auth/AuthScreen';
import { MetricCard } from '../components/MetricCard';
import { SectionTabs } from '../components/SectionTabs';
import { BudgetComparison } from '../components/reports/BudgetComparison';
import { GapAnalysisTable } from '../components/reports/GapAnalysisTable';
import { PieChartAnalysis } from '../components/reports/PieChartAnalysis';
import { ReportExportButton } from '../components/reports/ReportExportButton';
import { fetchAllMasters, getMasterBaseUrl, getMasterSourceMode } from '../lib/masterClient';
import {
  calculateAddonRevenue,
  calculateDashboard,
  calculateEffectiveOccupancyRate,
  calculatePatientGroupRows,
  calculateRoundedRequiredStaff,
  calculateStaffAssignmentRows,
} from '../lib/calculations';
import { calculateBudgetComparison, calculateGapAnalysis } from '../lib/gapAnalysis';
import { analyzeMonthlyResults, buildMonthlyResult } from '../lib/monthlyAnalysis';
import { buildReportData } from '../lib/reportGenerator';
import {
  deleteMonthlyResult,
  fetchMonthlyResults,
  fetchUserSettings,
  upsertMonthlyResult,
  upsertUserSettings,
} from '../lib/supabaseRepository';
import type {
  AddonSelection,
  AddonState,
  BasicCondition,
  BudgetTarget,
  ComparisonMode,
  CostInput,
  MasterLoadState,
  MonthlyResult,
  PatientGroup,
  SavedScenario,
  SetupCondition,
  StaffAssignment,
} from '../types/simulator';
import type {
  AddonMasterItem,
  CostTemplateMasterItem,
  FeeMasterItem,
  StaffStandardMasterItem,
} from '../types/master';

const SCENARIO_STORAGE_KEY = 'ltc-manager-scenario';
const LEGACY_SCENARIO_STORAGE_KEY = 'ryoyou-scenario';
const MHLW_FEE_SOURCE_URL = 'https://www.mhlw.go.jp/content/12400000/001686842.pdf';

const defaultBasic: BasicCondition = {
  totalBeds: 0,
  occupancyMode: 'manual',
  operatingPatientsInput: 0,
  occupancyRate: 0,
  daysPerMonth: 0,
  avgLengthOfStay: 0,
};

const defaultSetup: SetupCondition = {
  admissionType: '療養病棟入院料1',
  useLifeCare: false,
  nursingStaffingRatio: 0,
};

const defaultBudgetTarget: BudgetTarget = {
  monthlyRevenueTarget: 0,
  monthlyProfitTarget: 0,
  annualRevenueTarget: 0,
  annualProfitTarget: 0,
  targetMonth: '',
  memo: '',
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

const tabs = [
  { id: 'setup', label: '初回設定' },
  { id: 'nursing', label: '看護配置' },
  { id: 'basic', label: '基本条件' },
  { id: 'patients', label: '患者構成' },
  { id: 'staff', label: '人員配置' },
  { id: 'costs', label: '費用' },
  { id: 'budget', label: '予算入力' },
  { id: 'addons', label: '加算' },
  { id: 'analysis', label: '分析' },
];

const basicFields: Array<{
  label: string;
  field: keyof BasicCondition;
  min: number;
  max?: number;
  step: number;
  unit: string;
  percent?: boolean;
}> = [
  { label: '病床数', field: 'totalBeds', min: 0, step: 1, unit: '床' },
  { label: '月日数', field: 'daysPerMonth', min: 0, step: 1, unit: '日' },
  { label: '平均在院日数', field: 'avgLengthOfStay', min: 0, step: 1, unit: '日' },
];

type CostFieldConfig = {
  code: string;
  field: keyof CostInput;
  label: string;
  category: '変動費' | '固定費';
};

const costFields: CostFieldConfig[] = [
  { code: 'DRUGS', field: 'drugs', label: '薬剤費', category: '変動費' },
  { code: 'MATERIALS', field: 'materials', label: '医療材料費', category: '変動費' },
  { code: 'MEALS', field: 'meals', label: '給食費', category: '変動費' },
  { code: 'LINEN', field: 'linen', label: 'リネン費', category: '変動費' },
  { code: 'UTILITIES', field: 'utilities', label: '光熱費', category: '固定費' },
  { code: 'CLEANING', field: 'cleaning', label: '清掃委託費', category: '固定費' },
  { code: 'EQUIPMENT', field: 'equipment', label: '設備リース', category: '固定費' },
  { code: 'OTHER', field: 'other', label: 'その他固定費', category: '固定費' },
];

const nursingStaffingOptions = [
  { label: '未選択', value: 0, note: '人員配置へ自動反映しません' },
  { label: '20対1', value: 20, note: '患者20人あたり看護職員1人として計算' },
  { label: '25対1', value: 25, note: '患者25人あたり看護職員1人として計算' },
  { label: '15対1', value: 15, note: '患者15人あたり看護職員1人として計算' },
  { label: '13対1', value: 13, note: '患者13人あたり看護職員1人として計算' },
  { label: '10対1', value: 10, note: '患者10人あたり看護職員1人として計算' },
  { label: '7対1', value: 7, note: '患者7人あたり看護職員1人として計算' },
];

function buildAddonStatesFromMaster(addonMaster: AddonMasterItem[], selections: AddonSelection = {}): AddonState[] {
  return addonMaster.map((item) => {
    const selection = selections[item.code] as AddonSelection[string] | boolean | undefined;
    const selectionValues = typeof selection === 'object' ? selection : undefined;

    return {
      code: item.code,
      name: item.name,
      points: item.points ?? Math.round((item.monthlyAmount ?? 0) / 10),
      unit: item.unit ?? 'count',
      targetRatio: selectionValues?.targetRatio ?? item.defaultTargetRatio ?? 1,
      monthlyCount: selectionValues?.monthlyCount ?? item.defaultMonthlyCount ?? 0,
      sourceName: item.sourceName,
      sourceUrl: item.sourceUrl,
      description: item.description,
      enabled: typeof selection === 'boolean' ? selection : Boolean(selectionValues?.enabled),
    };
  });
}

function getAddonSelections(addons: AddonState[]): AddonSelection {
  return addons.reduce<AddonSelection>((selections, addon) => {
    selections[addon.code] = {
      enabled: addon.enabled,
      targetRatio: addon.targetRatio,
      monthlyCount: addon.monthlyCount,
    };
    return selections;
  }, {});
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

function toPatients(value: number) {
  return `${value.toFixed(1)}人`;
}

function toStaff(value: number) {
  return `${value.toFixed(1)}人`;
}

function toBeds(value: number) {
  return `${value.toFixed(1)}床`;
}

function toNumberInput(value: number) {
  return new Intl.NumberFormat('ja-JP', {
    maximumFractionDigits: 0,
  }).format(value);
}

function parseNumberInput(value: string) {
  const normalized = value.replace(/[^\d.-]/g, '');
  return Number(normalized) || 0;
}

function isNursingStaffAssignment(assignment: StaffAssignment) {
  return /看護(師|職員)/.test(assignment.role) && !/補助|助手/.test(assignment.role);
}

function getStaffCalculationBasisLabel(assignment: StaffAssignment) {
  return assignment.calculationBasis === 'totalBeds' ? '病床数' : '稼働患者数';
}

function getCurrentMonth() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function getMasterStatusLabel(state: MasterLoadState) {
  if (state.status === 'loading') {
    return '取得中';
  }
  if (state.status === 'success') {
    return '取得成功';
  }
  if (state.status === 'error') {
    return '取得失敗';
  }
  return '待機中';
}

function getMasterSourceModeLabel() {
  return getMasterSourceMode() === 'network' ? 'ネットワーク連携' : 'イントラ基本';
}

export default function HomePage() {
  return (
    <AuthProvider>
      <AuthenticatedHomePage />
    </AuthProvider>
  );
}

function AuthenticatedHomePage() {
  const { configured, loading: authLoading, user, signOut } = useAuth();

  if (authLoading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#f7f8f8] text-sm text-slate-500">
        認証状態を確認しています...
      </main>
    );
  }

  if (!configured || !user) {
    return <AuthScreen />;
  }

  return <SimulatorApp userId={user.id} userEmail={user.email ?? ''} onSignOut={signOut} />;
}

function SimulatorApp({
  userId,
  userEmail,
  onSignOut,
}: {
  userId: string;
  userEmail: string;
  onSignOut: () => Promise<void>;
}) {
  const pendingAddonSelectionsRef = useRef<AddonSelection>({});

  const [activeTab, setActiveTab] = useState('setup');
  const [masterState, setMasterState] = useState<MasterLoadState>({ status: 'idle' });
  const [feeMaster, setFeeMaster] = useState<FeeMasterItem[]>([]);
  const [addonMaster, setAddonMaster] = useState<AddonMasterItem[]>([]);
  const [staffMaster, setStaffMaster] = useState<StaffStandardMasterItem[]>([]);
  const [costMaster, setCostMaster] = useState<CostTemplateMasterItem[]>([]);

  const [setupCondition, setSetupCondition] = useState<SetupCondition>(defaultSetup);
  const [basicCondition, setBasicCondition] = useState<BasicCondition>(defaultBasic);
  const [patientGroups, setPatientGroups] = useState<PatientGroup[]>([]);
  const [staffAssignments, setStaffAssignments] = useState<StaffAssignment[]>([]);
  const [costInput, setCostInput] = useState<CostInput>(emptyCostInput);
  const [budgetTarget, setBudgetTarget] = useState<BudgetTarget>(defaultBudgetTarget);
  const [addons, setAddons] = useState<AddonState[]>([]);
  const [savedAvailable, setSavedAvailable] = useState(false);
  const [settingsMessage, setSettingsMessage] = useState<string>();
  const [settingsError, setSettingsError] = useState<string>();
  const [savingSettings, setSavingSettings] = useState(false);
  const [monthlyResults, setMonthlyResults] = useState<MonthlyResult[]>([]);
  const [monthlyTargetMonth, setMonthlyTargetMonth] = useState(getCurrentMonth());
  const [monthlyMemo, setMonthlyMemo] = useState('');
  const [comparisonMode, setComparisonMode] = useState<ComparisonMode>('previous_month');
  const [customComparisonMonth, setCustomComparisonMonth] = useState('');
  const [savingMonthly, setSavingMonthly] = useState(false);
  const [monthlyMessage, setMonthlyMessage] = useState<string>();
  const [monthlyError, setMonthlyError] = useState<string>();

  useEffect(() => {
    let ignore = false;

    setMasterState({ status: 'loading' });

    fetchAllMasters()
      .then((data) => {
        if (ignore) {
          return;
        }

        setFeeMaster(data.feeMaster);
        setAddonMaster(data.addonMaster);
        setStaffMaster(data.staffStandardMaster);
        setCostMaster(data.costTemplateMaster);

        setPatientGroups((current) => current);
        setStaffAssignments((current) => current);
        setCostInput((current) => current);
        setAddons((current) =>
          buildAddonStatesFromMaster(data.addonMaster, {
            ...getAddonSelections(current),
            ...pendingAddonSelectionsRef.current,
          }),
        );
        setMasterState({ status: 'success' });
      })
      .catch((error: unknown) => {
        if (ignore) {
          return;
        }

        setMasterState({
          status: 'error',
          errorMessage: error instanceof Error ? error.message : 'マスター取得に失敗しました',
        });
      });

    return () => {
      ignore = true;
    };
  }, []);

  useEffect(() => {
    setSavedAvailable(
      Boolean(
        window.localStorage.getItem(SCENARIO_STORAGE_KEY) ??
          window.localStorage.getItem(LEGACY_SCENARIO_STORAGE_KEY),
      ),
    );
  }, []);

  useEffect(() => {
    let ignore = false;

    Promise.all([fetchUserSettings(userId), fetchMonthlyResults(userId)])
      .then(([settings, results]) => {
        if (ignore) {
          return;
        }

        if (settings) {
          applyScenario(settings);
          setSavedAvailable(true);
          setSettingsMessage('保存済み設定を自動読み込みしました');
        }
        setMonthlyResults(results);
      })
      .catch((error: unknown) => {
        if (!ignore) {
          setSettingsError(error instanceof Error ? error.message : '保存データの読み込みに失敗しました');
        }
      });

    return () => {
      ignore = true;
    };
  }, [userId]);

  const dashboard = useMemo(
    () => calculateDashboard(basicCondition, patientGroups, staffAssignments, addons, costInput),
    [basicCondition, patientGroups, staffAssignments, addons, costInput],
  );

  const effectiveOccupancyRate = useMemo(() => calculateEffectiveOccupancyRate(basicCondition), [basicCondition]);

  const patientRows = useMemo(
    () => calculatePatientGroupRows(basicCondition, patientGroups),
    [basicCondition, patientGroups],
  );

  const staffRows = useMemo(
    () => calculateStaffAssignmentRows(basicCondition, staffAssignments),
    [basicCondition, staffAssignments],
  );

  const budgetComparisonRows = useMemo(
    () => calculateBudgetComparison(dashboard, budgetTarget),
    [dashboard, budgetTarget],
  );

  const gapAnalysis = useMemo(
    () =>
      calculateGapAnalysis({
        basicCondition,
        dashboard,
        patientRows,
        budgetTarget,
      }),
    [basicCondition, dashboard, patientRows, budgetTarget],
  );

  const monthlyRevenueAchievement =
    budgetTarget.monthlyRevenueTarget > 0 ? dashboard.totalRevenue / budgetTarget.monthlyRevenueTarget : 0;

  const currentMonthlyResult = useMemo(
    () =>
      buildMonthlyResult({
        targetMonth: monthlyTargetMonth,
        memo: monthlyMemo,
        dashboard,
        gapAnalysis,
        patientRows,
        staffRows,
        costInput,
        addons,
        budgetAchievementRate: monthlyRevenueAchievement,
      }),
    [
      addons,
      costInput,
      dashboard,
      gapAnalysis,
      monthlyMemo,
      monthlyRevenueAchievement,
      monthlyTargetMonth,
      patientRows,
      staffRows,
    ],
  );

  const monthlyAnalysis = useMemo(
    () => analyzeMonthlyResults(monthlyResults, monthlyTargetMonth, comparisonMode, customComparisonMonth),
    [comparisonMode, customComparisonMonth, monthlyResults, monthlyTargetMonth],
  );

  const reportData = useMemo(
    () =>
      buildReportData({
        basicCondition,
        setupCondition,
        dashboard,
        patientRows,
        staffRows,
        costInput,
        addons,
        budgetTarget,
        budgetComparison: budgetComparisonRows,
        gapAnalysis,
      }),
    [
      addons,
      basicCondition,
      budgetComparisonRows,
      budgetTarget,
      costInput,
      dashboard,
      gapAnalysis,
      patientRows,
      setupCondition,
      staffRows,
    ],
  );

  const costRows = useMemo(
    () =>
      costFields.map((item) => ({
        ...item,
        label: costMaster.find((masterItem) => masterItem.code === item.code)?.label ?? item.label,
      })),
    [costMaster],
  );

  const dashboardMetrics = [
    { label: '月間売上', value: toCurrency(dashboard.totalRevenue) },
    { label: '月間費用', value: toCurrency(dashboard.totalCost) },
    { label: '月間利益', value: toCurrency(dashboard.profit) },
    { label: '利益率', value: toPercent(dashboard.profitMargin) },
    { label: '稼働患者数', value: toPatients(dashboard.operatingPatients) },
    { label: '患者1人1日単価', value: toCurrency(dashboard.avgDailyUnitPrice) },
    { label: '必要職員数', value: toStaff(dashboard.totalRequiredStaff) },
    { label: '人件費率', value: toPercent(dashboard.personnelCostRate) },
    { label: '損益分岐稼働率', value: toPercent(dashboard.breakEvenOccupancyRate) },
  ];
  const headlineMetrics = dashboardMetrics.slice(0, 4);
  const detailMetrics = dashboardMetrics.slice(4);
  const budgetInsightMetrics = [
    { label: '予算達成率', value: toPercent(monthlyRevenueAchievement) },
    { label: '予算不足額', value: toCurrency(gapAnalysis.monthlyRevenueGap) },
    { label: '空床数', value: toBeds(gapAnalysis.vacantBeds) },
    { label: '必要追加患者数', value: `+${gapAnalysis.requiredAdditionalPatients}人` },
    { label: '推奨患者区分', value: gapAnalysis.recommendedPatientLabel, small: true },
  ];

  const masterCounts = [
    { label: 'fee-master', value: feeMaster.length },
    { label: 'addon-master', value: addonMaster.length },
    { label: 'staff-standard', value: staffMaster.length },
    { label: 'cost-template', value: costMaster.length },
  ];

  const masterBaseUrl = getMasterBaseUrl();

  const getScenarioPayload = (): SavedScenario => ({
    basicCondition,
    setupCondition,
    patientGroups,
    staffAssignments,
    costInput,
    addonSelections: getAddonSelections(addons),
    budgetTarget,
  });

  const applyScenario = (data: Partial<SavedScenario> & { addons?: AddonState[] }) => {
    const addonSelections = data.addonSelections ?? (Array.isArray(data.addons) ? getAddonSelections(data.addons) : {});

    if (data.basicCondition) {
      setBasicCondition({
        ...defaultBasic,
        ...data.basicCondition,
      });
    }
    if (data.setupCondition) {
      setSetupCondition({
        ...defaultSetup,
        ...data.setupCondition,
      });
    }
    if (data.patientGroups) {
      setPatientGroups(data.patientGroups);
    }
    if (data.staffAssignments) {
      setStaffAssignments(data.staffAssignments);
    }
    if (data.costInput) {
      setCostInput(data.costInput);
    }
    if (data.budgetTarget) {
      setBudgetTarget({
        ...defaultBudgetTarget,
        ...data.budgetTarget,
      });
      if (data.budgetTarget.targetMonth) {
        setMonthlyTargetMonth(data.budgetTarget.targetMonth);
      }
      if (data.budgetTarget.memo) {
        setMonthlyMemo(data.budgetTarget.memo);
      }
    }

    pendingAddonSelectionsRef.current = addonSelections;
    setAddons((current) => {
      const source = current.length > 0 ? current : buildAddonStatesFromMaster(addonMaster, addonSelections);
      return source.map((addon) => {
        const selection = addonSelections[addon.code];
        return typeof selection === 'object'
          ? {
              ...addon,
              enabled: selection.enabled,
              targetRatio: selection.targetRatio ?? addon.targetRatio,
              monthlyCount: selection.monthlyCount ?? addon.monthlyCount,
            }
          : { ...addon, enabled: Boolean(selection) };
      });
    });
  };

  const saveScenario = async () => {
    const payload: SavedScenario = {
      basicCondition,
      setupCondition,
      patientGroups,
      staffAssignments,
      costInput,
      addonSelections: getAddonSelections(addons),
      budgetTarget,
    };

    setSavingSettings(true);
    setSettingsMessage(undefined);
    setSettingsError(undefined);

    try {
      await upsertUserSettings(userId, payload);
      window.localStorage.setItem(SCENARIO_STORAGE_KEY, JSON.stringify(payload));
      setSavedAvailable(true);
      setSettingsMessage('設定を保存しました');
    } catch (error) {
      setSettingsError(error instanceof Error ? error.message : '設定保存に失敗しました');
    } finally {
      setSavingSettings(false);
    }
  };

  const loadScenario = () => {
    const saved =
      window.localStorage.getItem(SCENARIO_STORAGE_KEY) ??
      window.localStorage.getItem(LEGACY_SCENARIO_STORAGE_KEY);
    if (!saved) {
      return;
    }

    try {
      const data = JSON.parse(saved) as Partial<SavedScenario> & { addons?: AddonState[] };
      applyScenario(data);
      setSettingsMessage('ローカル保存のシナリオを読み込みました');
    } catch {
      setSavedAvailable(false);
    }
  };

  const updateBasicCondition = (field: keyof BasicCondition, value: number, percent?: boolean) => {
    setBasicCondition((current) => ({
      ...current,
      [field]: percent ? value / 100 : value,
    }));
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

  const applyFeeMasterToPatient = (id: string, code: string) => {
    const selected = feeMaster.find((item) => item.code === code);
    if (!selected) {
      return;
    }

    setPatientGroups((current) =>
      current.map((group) =>
        group.id === id
          ? {
              ...group,
              feeCode: selected.code,
              medicalCategory: selected.name,
              dailyPoints: setupCondition.useLifeCare ? selected.lifeCareDailyPoint ?? selected.dailyPoint : selected.dailyPoint,
            }
          : group,
      ),
    );
  };

  const addPatientGroup = () => {
    const selected = feeMaster[0];

    setPatientGroups((current) => [
      ...current,
      {
        id: `patient-custom-${Date.now()}`,
        feeCode: selected?.code,
        medicalCategory: selected?.name ?? '医療区分',
        adlCategory: 'ADL',
        ratio: 0,
        dailyPoints: setupCondition.useLifeCare ? selected?.lifeCareDailyPoint ?? selected?.dailyPoint ?? 0 : selected?.dailyPoint ?? 0,
      },
    ]);
  };

  const removePatientGroup = (id: string) => {
    setPatientGroups((current) => current.filter((group) => group.id !== id));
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

  const applyNursingStaffingRatio = (ratio: number) => {
    setSetupCondition((current) => ({
      ...current,
      nursingStaffingRatio: ratio,
    }));

    if (ratio <= 0) {
      return;
    }

    setStaffAssignments((current) => {
      const nursingMaster = staffMaster.find((item) => item.code === 'NURSE') ?? staffMaster.find((item) => /看護(師|職員)/.test(item.role));
      const existingIndex = current.findIndex(isNursingStaffAssignment);
      const existing = existingIndex >= 0 ? current[existingIndex] : undefined;
      const nextAssignment: StaffAssignment = {
        id: existing?.id ?? `staff-nursing-${Date.now()}`,
        role: existing?.role ?? nursingMaster?.role ?? '看護師',
        standardPerPatient: ratio,
        monthlySalary: existing?.monthlySalary ?? nursingMaster?.defaultSalary ?? 0,
        calculationBasis: 'totalBeds',
      };

      if (existingIndex < 0) {
        return [...current, nextAssignment];
      }

      return current.map((assignment, index) => (index === existingIndex ? nextAssignment : assignment));
    });
  };

  const applyStaffMasterToAssignment = (id: string, code: string) => {
    const selected = staffMaster.find((item) => item.code === code);
    if (!selected) {
      return;
    }

    const isNursingMaster = selected.code === 'NURSE' || /看護(師|職員)/.test(selected.role);
    const standardPerPatient =
      isNursingMaster && setupCondition.nursingStaffingRatio > 0
        ? setupCondition.nursingStaffingRatio
        : selected.standardPerPatient;

    setStaffAssignments((current) =>
      current.map((assignment) =>
        assignment.id === id
          ? {
              ...assignment,
              role: selected.role,
              standardPerPatient,
              monthlySalary: selected.defaultSalary,
              calculationBasis: isNursingMaster ? 'totalBeds' : 'operatingPatients',
            }
          : assignment,
      ),
    );
  };

  const addStaffAssignment = () => {
    const selected = staffMaster[0];

    setStaffAssignments((current) => [
      ...current,
      {
        id: `staff-custom-${Date.now()}`,
        role: selected?.role ?? '職種',
        standardPerPatient: selected?.standardPerPatient ?? 1,
        monthlySalary: selected?.defaultSalary ?? 0,
        calculationBasis: selected?.code === 'NURSE' ? 'totalBeds' : 'operatingPatients',
      },
    ]);
  };

  const removeStaffAssignment = (id: string) => {
    setStaffAssignments((current) => current.filter((assignment) => assignment.id !== id));
  };

  const updateCostInput = (field: keyof CostInput, value: number) => {
    setCostInput((current) => ({ ...current, [field]: Number(value) }));
  };

  const updateBudgetTarget = (field: keyof BudgetTarget, value: string | number) => {
    setBudgetTarget((current) => ({
      ...current,
      [field]: value,
    }));

    if (field === 'targetMonth' && typeof value === 'string') {
      setMonthlyTargetMonth(value);
    }
  };

  const saveMonthlyResult = async () => {
    if (!monthlyTargetMonth) {
      setMonthlyError('対象年月を入力してください');
      return;
    }

    setSavingMonthly(true);
    setMonthlyMessage(undefined);
    setMonthlyError(undefined);

    try {
      const saved = await upsertMonthlyResult(userId, currentMonthlyResult);
      setMonthlyResults((current) => {
        const others = current.filter((item) => item.targetMonth !== saved.targetMonth);
        return [saved, ...others].sort((a, b) => b.targetMonth.localeCompare(a.targetMonth));
      });
      setMonthlyMessage(`${saved.targetMonth} の月次実績を保存しました`);
    } catch (error) {
      setMonthlyError(error instanceof Error ? error.message : '月次実績の保存に失敗しました');
    } finally {
      setSavingMonthly(false);
    }
  };

  const removeMonthlyResult = async (id: string) => {
    setMonthlyMessage(undefined);
    setMonthlyError(undefined);

    try {
      await deleteMonthlyResult(id);
      setMonthlyResults((current) => current.filter((item) => item.id !== id));
      setMonthlyMessage('月次実績を削除しました');
    } catch (error) {
      setMonthlyError(error instanceof Error ? error.message : '月次実績の削除に失敗しました');
    }
  };

  const updateAddonEnabled = (code: string, enabled: boolean) => {
    setAddons((current) => current.map((addon) => (addon.code === code ? { ...addon, enabled } : addon)));
  };

  const updateAddonTargetRatio = (code: string, targetRatio: number) => {
    setAddons((current) => current.map((addon) => (addon.code === code ? { ...addon, targetRatio } : addon)));
  };

  const updateAddonMonthlyCount = (code: string, monthlyCount: number) => {
    setAddons((current) => current.map((addon) => (addon.code === code ? { ...addon, monthlyCount } : addon)));
  };

  const applySetupCondition = (nextSetup: SetupCondition) => {
    setSetupCondition(nextSetup);
    setPatientGroups((current) =>
      current.map((group) => {
        const selected = feeMaster.find((item) => item.code === group.feeCode);
        if (!selected) {
          return group;
        }

        return {
          ...group,
          medicalCategory: selected.name,
          dailyPoints: nextSetup.useLifeCare ? selected.lifeCareDailyPoint ?? selected.dailyPoint : selected.dailyPoint,
        };
      }),
    );
  };

  const addFeeAsPatientGroup = (item: FeeMasterItem) => {
    setPatientGroups((current) => [
      ...current,
      {
        id: `patient-fee-${item.code}-${Date.now()}`,
        feeCode: item.code,
        medicalCategory: item.name,
        adlCategory: item.admissionType ?? '療養病棟',
        ratio: 0,
        dailyPoints: setupCondition.useLifeCare ? item.lifeCareDailyPoint ?? item.dailyPoint : item.dailyPoint,
      },
    ]);
    setActiveTab('patients');
  };

  const renderBasicSection = () => (
    <section className="space-y-5">
      <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">稼働率入力</h2>
            <p className="mt-1 text-xs text-slate-500">手入力または稼働患者数からの自動計算を選択できます。</p>
          </div>
          <div className="inline-flex rounded-md border border-slate-300 bg-white p-1">
            {[
              { id: 'manual', label: '手入力' },
              { id: 'auto', label: '自動計算' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                className={`rounded px-3 py-1.5 text-xs font-semibold transition ${
                  (basicCondition.occupancyMode ?? 'manual') === item.id
                    ? 'bg-slate-950 text-white'
                    : 'text-slate-600 hover:bg-slate-50'
                }`}
                onClick={() =>
                  setBasicCondition((current) => ({
                    ...current,
                    occupancyMode: item.id as BasicCondition['occupancyMode'],
                  }))
                }
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {(basicCondition.occupancyMode ?? 'manual') === 'manual' ? (
            <label className="space-y-2 text-sm text-slate-700">
              <span className="font-medium text-slate-800">稼働率</span>
              <div className="flex overflow-hidden rounded-md border border-slate-300 bg-white focus-within:border-brand-500 focus-within:ring-2 focus-within:ring-brand-100">
                <input
                  type="number"
                  min={0}
                  max={100}
                  step={0.1}
                  value={Number((basicCondition.occupancyRate * 100).toFixed(2))}
                  className="w-full bg-white px-3 py-2.5 text-slate-900 outline-none"
                  onChange={(event) => updateBasicCondition('occupancyRate', Number(event.target.value), true)}
                />
                <span className="flex min-w-12 items-center justify-center border-l border-slate-200 bg-slate-50 px-3 text-slate-500">
                  %
                </span>
              </div>
            </label>
          ) : (
            <label className="space-y-2 text-sm text-slate-700">
              <span className="font-medium text-slate-800">稼働患者数</span>
              <div className="flex overflow-hidden rounded-md border border-slate-300 bg-white focus-within:border-brand-500 focus-within:ring-2 focus-within:ring-brand-100">
                <input
                  type="number"
                  min={0}
                  max={basicCondition.totalBeds || undefined}
                  step={0.1}
                  value={basicCondition.operatingPatientsInput ?? 0}
                  className="w-full bg-white px-3 py-2.5 text-slate-900 outline-none"
                  onChange={(event) => updateBasicCondition('operatingPatientsInput', Number(event.target.value))}
                />
                <span className="flex min-w-12 items-center justify-center border-l border-slate-200 bg-slate-50 px-3 text-slate-500">
                  人
                </span>
              </div>
            </label>
          )}
          <div className="rounded-md border border-slate-200 bg-white px-3 py-2.5">
            <div className="text-xs font-medium text-slate-500">計算後の稼働率</div>
            <div className="mt-1 text-lg font-semibold tabular-nums text-slate-950">
              {toPercent(effectiveOccupancyRate)}
            </div>
          </div>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {basicFields.map((item) => {
          const rawValue = basicCondition[item.field];
          const numericValue = typeof rawValue === 'number' ? rawValue : 0;
          const displayValue = item.percent ? numericValue * 100 : numericValue;

          return (
            <label key={item.field} className="space-y-2 text-sm text-slate-700">
              <span className="font-medium text-slate-800">{item.label}</span>
              <div className="flex overflow-hidden rounded-md border border-slate-300 bg-white focus-within:border-brand-500 focus-within:ring-2 focus-within:ring-brand-100">
                <input
                  type="number"
                  value={Number(displayValue.toFixed(2))}
                  min={item.min}
                  max={item.max}
                  step={item.step}
                  className="w-full bg-white px-3 py-2.5 text-slate-900 outline-none"
                  onChange={(event) => updateBasicCondition(item.field, Number(event.target.value), item.percent)}
                />
                <span className="flex min-w-12 items-center justify-center border-l border-slate-200 bg-slate-50 px-3 text-slate-500">
                  {item.unit}
                </span>
              </div>
            </label>
          );
        })}
      </div>
      <div className="grid gap-3 border-t border-slate-200 pt-5 sm:grid-cols-3">
        {[
          { label: '稼働患者数', value: toPatients(dashboard.operatingPatients) },
          { label: '平均1日単価', value: toCurrency(dashboard.avgDailyUnitPrice) },
          { label: '満床時売上', value: toCurrency(dashboard.fullOccupancyRevenue) },
        ].map((item) => (
          <div key={item.label}>
            <div className="text-xs font-medium text-slate-500">{item.label}</div>
            <div className="mt-1 text-lg font-semibold tabular-nums text-slate-950">{item.value}</div>
          </div>
        ))}
      </div>
    </section>
  );

  const renderSetupSection = () => {
    const filteredFees = feeMaster.filter((item) => item.admissionType === setupCondition.admissionType);

    return (
      <section className="space-y-5">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">初回設定</h2>
          <p className="mt-1 text-sm text-slate-500">
            令和8年度の厚生労働省 医科診療報酬点数表をもとに、取得する療養病棟入院基本料を選択します。
          </p>
        </div>

        <div className="grid gap-4 border-b border-slate-200 pb-5 md:grid-cols-3">
          <label className="space-y-2 text-sm text-slate-700">
            <span className="font-medium text-slate-800">病棟入院料区分</span>
            <select
              value={setupCondition.admissionType}
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2.5 text-sm"
              onChange={(event) =>
                applySetupCondition({
                  ...setupCondition,
                  admissionType: event.target.value as SetupCondition['admissionType'],
                })
              }
            >
              <option value="療養病棟入院料1">療養病棟入院料1</option>
              <option value="療養病棟入院料2">療養病棟入院料2</option>
            </select>
          </label>

          <label className="space-y-2 text-sm text-slate-700">
            <span className="font-medium text-slate-800">生活療養</span>
            <select
              value={setupCondition.useLifeCare ? 'yes' : 'no'}
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2.5 text-sm"
              onChange={(event) =>
                applySetupCondition({
                  ...setupCondition,
                  useLifeCare: event.target.value === 'yes',
                })
              }
            >
              <option value="no">通常点数</option>
              <option value="yes">生活療養の点数</option>
            </select>
          </label>

          <div className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm">
            <div className="font-medium text-slate-800">公式ソース</div>
            <a
              href={MHLW_FEE_SOURCE_URL}
              className="mt-1 block break-all text-xs text-brand-700"
              target="_blank"
              rel="noreferrer"
            >
              厚生労働省 令和8年度 医科診療報酬点数表
            </a>
          </div>
        </div>

        <div className="overflow-x-auto rounded-lg border border-slate-200">
          <table className="min-w-[760px] divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50 text-left text-xs font-semibold text-slate-500">
              <tr>
                <th className="px-3 py-3">区分</th>
                <th className="px-3 py-3">診療報酬</th>
                <th className="px-3 py-3">通常点数</th>
                <th className="px-3 py-3">生活療養</th>
                <th className="px-3 py-3">患者構成</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 bg-white">
              {filteredFees.map((item) => (
                <tr key={item.code}>
                  <td className="px-3 py-3 text-slate-500">{item.code}</td>
                  <td className="px-3 py-3 font-medium text-slate-900">{item.name}</td>
                  <td className="px-3 py-3 tabular-nums text-slate-700">{item.dailyPoint.toLocaleString()}点/日</td>
                  <td className="px-3 py-3 tabular-nums text-slate-700">
                    {(item.lifeCareDailyPoint ?? item.dailyPoint).toLocaleString()}点/日
                  </td>
                  <td className="px-3 py-3">
                    <button
                      type="button"
                      className="rounded-md border border-slate-300 px-2 py-1 text-xs font-semibold text-slate-600 transition hover:border-brand-300 hover:text-brand-700"
                      onClick={() => addFeeAsPatientGroup(item)}
                    >
                      追加
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    );
  };

  const renderNursingStaffingSection = () => {
    const nursingRatio = setupCondition.nursingStaffingRatio;
    const requiredByBeds = nursingRatio > 0 ? basicCondition.totalBeds / nursingRatio : 0;
    const nursingRow = staffRows.find(isNursingStaffAssignment);
    const selectedOption = nursingStaffingOptions.find((item) => item.value === nursingRatio);

    return (
      <section className="space-y-5">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">看護配置基準設定</h2>
          <p className="mt-1 text-sm text-slate-500">
            看護配置の「何対1」を選択すると、人員配置の看護師行へ反映します。必要人数は病床数を基礎に計算します。
          </p>
        </div>

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_260px]">
          <div className="rounded-lg border border-slate-200 bg-white p-4">
            <label className="block text-sm font-semibold text-slate-800">
              看護配置基準
              <select
                value={nursingRatio}
                className="mt-2 w-full rounded-md border border-slate-300 bg-white px-3 py-2.5 text-sm font-normal text-slate-900 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                onChange={(event) => applyNursingStaffingRatio(Number(event.target.value))}
              >
                {nursingStaffingOptions.map((item) => (
                  <option key={item.label} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>

            <div className="mt-4 rounded-md border border-brand-200 bg-brand-50 px-3 py-2 text-sm leading-6 text-slate-700">
              {selectedOption?.note ?? '選択した看護配置基準を人員配置へ反映します。'}
            </div>

            <p className="mt-3 text-xs leading-5 text-slate-500">
              この設定はシミュレーション上の反映です。正式な施設基準、看護職員と看護師比率、夜勤要件、届出可否は厚生労働省資料と地方厚生局の届出情報で確認してください。
            </p>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
            <div className="text-xs font-medium text-slate-500">病床数</div>
            <div className="mt-1 text-xl font-semibold tabular-nums text-slate-950">{basicCondition.totalBeds.toLocaleString()}床</div>
            <div className="mt-4 text-xs font-medium text-slate-500">選択中の基準</div>
            <div className="mt-1 text-xl font-semibold tabular-nums text-slate-950">
              {nursingRatio > 0 ? `${nursingRatio}対1` : '未選択'}
            </div>
            <div className="mt-4 text-xs font-medium text-slate-500">必要看護師数</div>
            <div className="mt-1 text-xl font-semibold tabular-nums text-slate-950">{toStaff(requiredByBeds)}</div>
            <div className="mt-1 text-xs text-slate-500">切り上げ {calculateRoundedRequiredStaff(requiredByBeds)}人</div>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <h3 className="text-sm font-semibold text-slate-900">人員配置への反映状況</h3>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            <div>
              <div className="text-xs font-medium text-slate-500">対象職種</div>
              <div className="mt-1 font-semibold text-slate-900">{nursingRow?.role ?? '未作成'}</div>
            </div>
            <div>
              <div className="text-xs font-medium text-slate-500">人員配置の配置基準</div>
              <div className="mt-1 font-semibold tabular-nums text-slate-900">
                {nursingRow ? `${nursingRow.standardPerPatient}対1` : '-'}
              </div>
            </div>
            <div>
              <div className="text-xs font-medium text-slate-500">算定基礎</div>
              <div className="mt-1 font-semibold text-slate-900">
                {nursingRow ? getStaffCalculationBasisLabel(nursingRow) : '-'}
              </div>
            </div>
          </div>
        </div>
      </section>
    );
  };

  const renderPatientSection = () => (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">患者構成</h2>
          <p className="mt-1 text-sm text-slate-500">fee-master.json: {feeMaster.length}件</p>
        </div>
        <button
          type="button"
          className="rounded-md bg-brand-600 px-3 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-700"
          onClick={addPatientGroup}
        >
          区分を追加
        </button>
      </div>
      <div className="overflow-x-auto rounded-lg border border-slate-200">
        <table className="min-w-[1120px] divide-y divide-slate-200 text-sm">
          <thead className="bg-slate-50 text-left text-xs font-semibold text-slate-500">
            <tr>
              <th className="min-w-[240px] whitespace-normal break-words px-3 py-3 text-left">マスター</th>
              <th className="min-w-[220px] whitespace-normal break-words px-3 py-3 text-left">医療区分</th>
              <th className="min-w-[160px] whitespace-normal break-words px-3 py-3 text-left">ADL区分</th>
              <th className="min-w-[120px] px-3 py-3 text-right">患者割合</th>
              <th className="min-w-[120px] px-3 py-3 text-right">1日点数</th>
              <th className="min-w-[120px] px-3 py-3 text-right">患者数</th>
              <th className="min-w-[150px] px-3 py-3 text-right">月間売上</th>
              <th className="min-w-[88px] px-3 py-3 text-left">操作</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 bg-white">
            {patientRows.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-3 py-8 text-center text-slate-500">
                  {masterState.status === 'loading' ? 'マスター取得中' : '患者区分が未設定です'}
                </td>
              </tr>
            ) : (
              patientRows.map((row) => {
                const selectedFeeCode =
                  row.feeCode ??
                  feeMaster.find((item) => item.name === row.medicalCategory && item.dailyPoint === row.dailyPoints)?.code ??
                  '';

                return (
                  <tr key={row.id}>
                    <td className="min-w-[240px] whitespace-normal break-words px-3 py-3 text-left">
                      <select
                        value={selectedFeeCode}
                        className="w-full rounded-md border border-slate-300 bg-white px-2 py-2 text-sm"
                        onChange={(event) => applyFeeMasterToPatient(row.id, event.target.value)}
                      >
                        <option value="">手入力</option>
                        {feeMaster.map((item) => (
                          <option key={item.code} value={item.code}>
                            {item.name}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="min-w-[220px] whitespace-normal break-words px-3 py-3 text-left">
                      <input
                        className="w-full rounded-md border border-slate-300 bg-white px-2 py-2 text-sm"
                        value={row.medicalCategory}
                        onChange={(event) => updatePatientGroup(row.id, 'medicalCategory', event.target.value)}
                      />
                    </td>
                    <td className="min-w-[160px] whitespace-normal break-words px-3 py-3 text-left">
                      <input
                        className="w-full rounded-md border border-slate-300 bg-white px-2 py-2 text-sm"
                        value={row.adlCategory}
                        onChange={(event) => updatePatientGroup(row.id, 'adlCategory', event.target.value)}
                      />
                    </td>
                    <td className="min-w-[120px] px-3 py-3 text-right">
                      <div className="flex overflow-hidden rounded-md border border-slate-300">
                        <input
                          type="number"
                          min={0}
                          max={100}
                          step={0.1}
                          className="w-full px-2 py-2 text-right text-sm outline-none"
                          value={Number((row.ratio * 100).toFixed(2))}
                          onChange={(event) => updatePatientGroup(row.id, 'ratio', Number(event.target.value) / 100)}
                        />
                        <span className="flex items-center border-l border-slate-200 bg-slate-50 px-2 text-slate-500">%</span>
                      </div>
                    </td>
                    <td className="min-w-[120px] px-3 py-3 text-right">
                      <input
                        type="number"
                        min={0}
                        step={1}
                        className="w-full rounded-md border border-slate-300 bg-white px-2 py-2 text-right text-sm"
                        value={row.dailyPoints}
                        onChange={(event) => updatePatientGroup(row.id, 'dailyPoints', Number(event.target.value))}
                      />
                    </td>
                    <td className="min-w-[120px] px-3 py-3 text-right text-slate-700">{toPatients(row.patientCount)}</td>
                    <td className="min-w-[150px] px-3 py-3 text-right font-medium text-slate-900">
                      {toCurrency(row.monthlyRevenue)}
                    </td>
                    <td className="min-w-[88px] px-3 py-3 text-left">
                      <button
                        type="button"
                        className="rounded-md border border-slate-300 px-2 py-1 text-xs font-semibold text-slate-600 transition hover:border-rose-300 hover:text-rose-700 disabled:cursor-not-allowed disabled:opacity-40"
                        disabled={patientRows.length <= 1}
                        onClick={() => removePatientGroup(row.id)}
                      >
                        削除
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </section>
  );

  const renderStaffSection = () => (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">人員配置</h2>
          <p className="mt-1 text-sm text-slate-500">
            staff-standard-master.json: {staffMaster.length}件。配置基準は「患者何人あたり職員1人」の分母として計算します。
          </p>
        </div>
        <button
          type="button"
          className="rounded-md bg-brand-600 px-3 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-700"
          onClick={addStaffAssignment}
        >
          職種を追加
        </button>
      </div>
      <div className="overflow-x-auto rounded-lg border border-slate-200">
        <table className="min-w-[1140px] divide-y divide-slate-200 text-sm">
          <thead className="bg-slate-50 text-left text-xs font-semibold text-slate-500">
            <tr>
              <th className="min-w-[180px] whitespace-normal break-words px-3 py-3 text-left">マスター</th>
              <th className="min-w-[160px] whitespace-normal break-words px-3 py-3 text-left">職種名</th>
              <th className="min-w-[140px] whitespace-normal break-words px-3 py-3 text-right">配置基準（患者/人）</th>
              <th className="min-w-[110px] px-3 py-3 text-left">算定基礎</th>
              <th className="min-w-[140px] px-3 py-3 text-right">月額単価</th>
              <th className="min-w-[140px] px-3 py-3 text-right">必要人数</th>
              <th className="min-w-[150px] px-3 py-3 text-right">月額人件費</th>
              <th className="min-w-[220px] whitespace-normal break-words px-3 py-3 text-left">説明</th>
              <th className="min-w-[88px] px-3 py-3 text-left">操作</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 bg-white">
            {staffRows.length === 0 ? (
              <tr>
                <td colSpan={9} className="px-3 py-8 text-center text-slate-500">
                  {masterState.status === 'loading' ? 'マスター取得中' : '人員配置が未設定です'}
                </td>
              </tr>
            ) : (
              staffRows.map((row) => {
                const selectedStaff = staffMaster.find(
                  (item) =>
                    item.role === row.role &&
                    item.standardPerPatient === row.standardPerPatient &&
                    item.defaultSalary === row.monthlySalary,
                );
                const selectedStaffCode = selectedStaff?.code ?? '';

                return (
                  <tr key={row.id}>
                    <td className="min-w-[180px] whitespace-normal break-words px-3 py-3 text-left">
                      <select
                        value={selectedStaffCode}
                        className="w-full rounded-md border border-slate-300 bg-white px-2 py-2 text-sm"
                        onChange={(event) => applyStaffMasterToAssignment(row.id, event.target.value)}
                      >
                        <option value="">手入力</option>
                        {staffMaster.map((item) => (
                          <option key={item.code} value={item.code}>
                            {item.role}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="min-w-[160px] whitespace-normal break-words px-3 py-3 text-left">
                      <input
                        className="w-full rounded-md border border-slate-300 bg-white px-2 py-2 text-sm"
                        value={row.role}
                        onChange={(event) => updateStaffAssignment(row.id, 'role', event.target.value)}
                      />
                    </td>
                    <td className="min-w-[140px] whitespace-normal break-words px-3 py-3 text-right">
                      <input
                        type="number"
                        min={1}
                        step={0.1}
                        className="w-full rounded-md border border-slate-300 bg-white px-2 py-2 text-right text-sm"
                        value={row.standardPerPatient}
                        onChange={(event) =>
                          updateStaffAssignment(row.id, 'standardPerPatient', Number(event.target.value))
                        }
                      />
                    </td>
                    <td className="min-w-[110px] px-3 py-3 text-left text-slate-700">
                      {getStaffCalculationBasisLabel(row)}
                    </td>
                    <td className="min-w-[140px] px-3 py-3 text-right">
                      <input
                        type="number"
                        min={0}
                        step={1000}
                        className="w-full rounded-md border border-slate-300 bg-white px-2 py-2 text-right text-sm"
                        value={row.monthlySalary}
                        onChange={(event) => updateStaffAssignment(row.id, 'monthlySalary', Number(event.target.value))}
                      />
                    </td>
                    <td className="min-w-[140px] px-3 py-3 text-right text-slate-700">
                      <div>{toStaff(row.required)}</div>
                      <div className="text-xs text-slate-500">切り上げ {row.roundedRequired}人</div>
                    </td>
                    <td className="min-w-[150px] px-3 py-3 text-right font-medium text-slate-900">
                      {toCurrency(row.monthlyCost)}
                    </td>
                    <td className="min-w-[220px] whitespace-normal break-words px-3 py-3 text-left text-slate-600">
                      {selectedStaff?.description ?? '手入力の職種です'}
                    </td>
                    <td className="min-w-[88px] px-3 py-3 text-left">
                      <button
                        type="button"
                        className="rounded-md border border-slate-300 px-2 py-1 text-xs font-semibold text-slate-600 transition hover:border-rose-300 hover:text-rose-700 disabled:cursor-not-allowed disabled:opacity-40"
                        disabled={staffRows.length <= 1}
                        onClick={() => removeStaffAssignment(row.id)}
                      >
                        削除
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </section>
  );

  const renderCostSection = () => (
    <section className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">費用入力</h2>
        <p className="mt-1 text-sm text-slate-500">cost-template-master.json: {costMaster.length}件</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {costRows.map((item) => (
          <label key={item.field} className="space-y-2 text-sm text-slate-700">
            <span className="flex items-center justify-between gap-3">
              <span className="font-medium text-slate-800">{item.label}</span>
              <span className="text-xs text-slate-500">{item.category}</span>
            </span>
            <div className="flex overflow-hidden rounded-md border border-slate-300 bg-white focus-within:border-brand-500 focus-within:ring-2 focus-within:ring-brand-100">
              <input
                type="number"
                min={0}
                step={1000}
                value={costInput[item.field]}
                className="w-full bg-white px-3 py-2.5 text-slate-900 outline-none"
                onChange={(event) => updateCostInput(item.field, Number(event.target.value))}
              />
              <span className="flex min-w-12 items-center justify-center border-l border-slate-200 bg-slate-50 px-3 text-slate-500">
                円
              </span>
            </div>
          </label>
        ))}
      </div>
      <div className="grid gap-3 border-t border-slate-200 pt-5 sm:grid-cols-2">
        {[
          { label: '変動費合計', value: toCurrency(dashboard.totalVariableCost) },
          { label: '固定費合計', value: toCurrency(dashboard.totalFixedCost) },
        ].map((item) => (
          <div key={item.label}>
            <div className="text-xs font-medium text-slate-500">{item.label}</div>
            <div className="mt-1 text-lg font-semibold tabular-nums text-slate-950">{item.value}</div>
          </div>
        ))}
      </div>
    </section>
  );

  const renderBudgetSection = () => {
    const monthlyFields: Array<{ label: string; field: keyof BudgetTarget }> = [
      { label: '月間目標売上', field: 'monthlyRevenueTarget' },
      { label: '月間目標利益', field: 'monthlyProfitTarget' },
    ];
    const annualFields: Array<{ label: string; field: keyof BudgetTarget }> = [
      { label: '年間目標売上', field: 'annualRevenueTarget' },
      { label: '年間目標利益', field: 'annualProfitTarget' },
    ];

    const renderMoneyField = (item: { label: string; field: keyof BudgetTarget }) => {
      const value = budgetTarget[item.field];

      return (
        <label key={item.field} className="space-y-2 text-sm text-slate-700">
          <span className="font-medium text-slate-800">{item.label}</span>
          <div className="flex overflow-hidden rounded-md border border-slate-300 bg-white focus-within:border-brand-500 focus-within:ring-2 focus-within:ring-brand-100">
            <input
              inputMode="numeric"
              value={toNumberInput(typeof value === 'number' ? value : 0)}
              className="w-full bg-white px-3 py-2.5 text-right tabular-nums text-slate-900 outline-none"
              onChange={(event) => updateBudgetTarget(item.field, parseNumberInput(event.target.value))}
            />
            <span className="flex min-w-12 items-center justify-center border-l border-slate-200 bg-slate-50 px-3 text-slate-500">
              円
            </span>
          </div>
        </label>
      );
    };

    return (
      <section className="space-y-5">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">予算入力</h2>
          <p className="mt-1 text-sm text-slate-500">入力変更はダッシュボードと予算比較資料に即時反映されます。</p>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-lg border border-slate-200 bg-white p-4">
            <h3 className="text-sm font-semibold text-slate-900">月間予算</h3>
            <div className="mt-4 grid gap-4">{monthlyFields.map(renderMoneyField)}</div>
          </div>
          <div className="rounded-lg border border-slate-200 bg-white p-4">
            <h3 className="text-sm font-semibold text-slate-900">年間予算</h3>
            <div className="mt-4 grid gap-4">{annualFields.map(renderMoneyField)}</div>
          </div>
        </div>

        <div className="grid gap-4 lg:grid-cols-[220px_minmax(0,1fr)]">
          <label className="space-y-2 text-sm text-slate-700">
            <span className="font-medium text-slate-800">予算対象月</span>
            <input
              type="month"
              value={budgetTarget.targetMonth ?? ''}
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2.5 text-slate-900 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
              onChange={(event) => updateBudgetTarget('targetMonth', event.target.value)}
            />
          </label>
          <label className="space-y-2 text-sm text-slate-700">
            <span className="font-medium text-slate-800">予算メモ</span>
            <textarea
              value={budgetTarget.memo ?? ''}
              rows={3}
              className="w-full resize-y rounded-md border border-slate-300 bg-white px-3 py-2.5 text-slate-900 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
              onChange={(event) => updateBudgetTarget('memo', event.target.value)}
            />
          </label>
        </div>

        <div className="space-y-3 border-t border-slate-200 pt-5">
          <h3 className="text-sm font-semibold text-slate-900">予算比較</h3>
          <BudgetComparison rows={budgetComparisonRows} />
        </div>

        <div className="space-y-3 border-t border-slate-200 pt-5">
          <h3 className="text-sm font-semibold text-slate-900">円グラフ分析</h3>
          <PieChartAnalysis analysis={reportData.pieChartAnalysis} />
        </div>

        <div className="space-y-3 border-t border-slate-200 pt-5">
          <h3 className="text-sm font-semibold text-slate-900">予算達成ギャップ分析</h3>
          <GapAnalysisTable result={gapAnalysis} />
        </div>
      </section>
    );
  };

  const renderAddonSection = () => (
    <section className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">加算 / その他収入</h2>
        <p className="mt-1 text-sm text-slate-500">addon-master.json: {addonMaster.length}件</p>
      </div>
      <div className="grid gap-3">
        {addons.length === 0 ? (
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">
            {masterState.status === 'loading' ? 'マスター取得中' : '加算が未設定です'}
          </div>
        ) : (
          addons.map((addon) => {
            const addonRevenue = calculateAddonRevenue(addon, dashboard.operatingPatients, basicCondition.daysPerMonth);

            return (
              <div
                key={addon.code}
                className="grid gap-3 rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700 md:grid-cols-[minmax(0,1fr)_220px_96px]"
              >
                <label className="flex items-start gap-3">
                  <input
                    type="checkbox"
                    checked={addon.enabled}
                    onChange={(event) => updateAddonEnabled(addon.code, event.target.checked)}
                    className="mt-1 h-5 w-5 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                  />
                  <span>
                    <span className="block font-medium text-slate-900">{addon.name}</span>
                    <span className="block text-slate-500">
                      {addon.points.toLocaleString()}点 / {addon.unit === 'patient_day' ? '患者日' : '回'}
                    </span>
                    {addon.description ? <span className="block text-xs text-slate-500">{addon.description}</span> : null}
                    {addon.sourceName ? <span className="block text-xs text-slate-400">{addon.sourceName}</span> : null}
                    {addon.sourceUrl ? (
                      <a
                        href={addon.sourceUrl}
                        className="mt-1 inline-flex text-xs font-medium text-brand-700 hover:text-brand-800"
                        target="_blank"
                        rel="noreferrer"
                      >
                        原典を開く
                      </a>
                    ) : null}
                  </span>
                </label>
                <div>
                  {addon.unit === 'patient_day' ? (
                    <label className="block text-xs text-slate-500">
                      対象患者割合
                      <div className="mt-1 flex overflow-hidden rounded-md border border-slate-300">
                        <input
                          type="number"
                          min={0}
                          max={100}
                          step={1}
                          value={Number((addon.targetRatio * 100).toFixed(1))}
                          className="w-full px-2 py-1.5 text-sm outline-none"
                          onChange={(event) => updateAddonTargetRatio(addon.code, Number(event.target.value) / 100)}
                        />
                        <span className="flex items-center border-l border-slate-200 bg-slate-50 px-2">%</span>
                      </div>
                    </label>
                  ) : (
                    <label className="block text-xs text-slate-500">
                      算定回数/月
                      <input
                        type="number"
                        min={0}
                        step={1}
                        value={addon.monthlyCount}
                        className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1.5 text-sm outline-none"
                        onChange={(event) => updateAddonMonthlyCount(addon.code, Number(event.target.value))}
                      />
                    </label>
                  )}
                </div>
                <div className="text-right">
                  <div className="text-xs text-slate-500">月額換算</div>
                  <div className="mt-1 font-semibold tabular-nums text-slate-950">{toCurrency(addonRevenue)}</div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </section>
  );

  const renderAnalysisSection = () => (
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
  );

  const activeSection = (() => {
    if (activeTab === 'patients') {
      return renderPatientSection();
    }
    if (activeTab === 'nursing') {
      return renderNursingStaffingSection();
    }
    if (activeTab === 'staff') {
      return renderStaffSection();
    }
    if (activeTab === 'costs') {
      return renderCostSection();
    }
    if (activeTab === 'budget') {
      return renderBudgetSection();
    }
    if (activeTab === 'addons') {
      return renderAddonSection();
    }
    if (activeTab === 'analysis') {
      return renderAnalysisSection();
    }
    if (activeTab === 'setup') {
      return renderSetupSection();
    }
    return renderBasicSection();
  })();

  return (
    <main className="min-h-screen bg-[#f7f8f8] text-slate-950">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <img src="/logo.svg" alt="LTC Manager" className="h-10 w-auto shrink-0" />
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-950">LTC Manager</p>
              <h1 className="truncate text-sm font-medium text-slate-500 sm:text-base">
                療養型病棟 経営・人員配置シミュレーター
              </h1>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <div className="hidden max-w-[220px] items-center truncate rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-500 sm:flex">
              {userEmail}
            </div>
            <button
              type="button"
              className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 transition hover:border-slate-400 disabled:cursor-not-allowed disabled:opacity-50"
              onClick={loadScenario}
              disabled={!savedAvailable}
            >
              読み込み
            </button>
            <button
              type="button"
              className="rounded-md bg-slate-950 px-3 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-slate-800"
              onClick={saveScenario}
              disabled={savingSettings}
            >
              {savingSettings ? '保存中' : '設定保存'}
            </button>
            <button
              type="button"
              className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 transition hover:border-slate-400"
              onClick={onSignOut}
            >
              ログアウト
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6 lg:px-8">
        <section className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {headlineMetrics.map((item) => (
            <MetricCard key={item.label} label={item.label} value={item.value} />
          ))}
        </section>

        <section className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          {budgetInsightMetrics.map((item) => (
            <MetricCard key={item.label} label={item.label} value={item.value} small={item.small} />
          ))}
        </section>

        <section className="mb-5 rounded-lg border border-slate-200 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(420px,1.4fr)]">
            <div>
              <div className="inline-flex rounded-md border border-brand-200 bg-brand-50 px-2.5 py-1 text-xs font-semibold text-brand-800">
                運用モード: {getMasterSourceModeLabel()}
              </div>
              <div className="mt-3 text-sm font-semibold text-slate-900">
                マスター状態: {getMasterStatusLabel(masterState)}
              </div>
              <div className="mt-1 break-all text-sm text-slate-500">取得元: {masterBaseUrl}</div>
              <div className="mt-1 text-sm text-slate-500">
                点数は厚生労働省の公開資料を参照したサンプルです。算定可否と施設基準は原典で確認してください。
              </div>
              {masterState.errorMessage ? <div className="mt-2 text-sm text-rose-700">{masterState.errorMessage}</div> : null}
              {settingsMessage ? <div className="mt-2 text-sm text-emerald-700">{settingsMessage}</div> : null}
              {settingsError ? <div className="mt-2 text-sm text-rose-700">{settingsError}</div> : null}
            </div>
            <div className="grid gap-2 sm:grid-cols-4">
              {masterCounts.map((item) => (
                <div key={item.label} className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2">
                  <div className="truncate text-xs text-slate-500">{item.label}</div>
                  <div className="mt-1 text-sm font-semibold tabular-nums text-slate-900">{item.value}件</div>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="grid gap-5 lg:grid-cols-[220px_minmax(0,1fr)_320px]">
          <aside className="hidden lg:block lg:sticky lg:top-20 lg:self-start">
            <nav className="rounded-lg border border-slate-200 bg-white p-2 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
              {tabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  className={`mb-1 flex w-full items-center rounded-md px-3 py-2 text-left text-sm font-medium transition last:mb-0 ${
                    activeTab === tab.id
                      ? 'bg-slate-950 text-white'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-950'
                  }`}
                  onClick={() => setActiveTab(tab.id)}
                >
                  {tab.label}
                </button>
              ))}
            </nav>
          </aside>

          <div className="rounded-lg border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <div className="border-b border-slate-200 p-3 lg:hidden">
              <SectionTabs tabs={tabs} activeTab={activeTab} onChange={setActiveTab} />
            </div>
            <div className="p-4 sm:p-5">{activeSection}</div>
          </div>

          <aside className="space-y-4 lg:sticky lg:top-20 lg:self-start">
            <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-base font-semibold text-slate-900">ダッシュボード</h2>
                <ReportExportButton reportData={reportData} />
              </div>
              <div className="mt-3 divide-y divide-slate-200">
                {detailMetrics.map((item) => (
                  <div key={item.label} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                    <span className="text-slate-500">{item.label}</span>
                    <span className="font-semibold tabular-nums text-slate-950">{item.value}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
              <h2 className="text-base font-semibold text-slate-900">人員サマリー</h2>
              <div className="mt-3 space-y-2 text-sm text-slate-700">
                <div className="flex justify-between gap-3">
                  <span>必要職員数</span>
                  <span className="font-semibold tabular-nums text-slate-900">{toStaff(dashboard.totalRequiredStaff)}</span>
                </div>
                <div className="flex justify-between gap-3">
                  <span>切り上げ</span>
                  <span className="font-semibold tabular-nums text-slate-900">
                    {calculateRoundedRequiredStaff(dashboard.totalRequiredStaff)}人
                  </span>
                </div>
                <div className="flex justify-between gap-3">
                  <span>月額人件費</span>
                  <span className="font-semibold tabular-nums text-slate-900">{toCurrency(dashboard.totalPersonnelCost)}</span>
                </div>
              </div>
            </div>
          </aside>
        </section>
      </div>
    </main>
  );
}
