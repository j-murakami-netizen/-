export type FeeMasterItem = {
  code: string;
  name: string;
  dailyPoint: number;
  description?: string;
};

export type AddonMasterItem = {
  code: string;
  name: string;
  monthlyAmount: number;
  description?: string;
};

export type StaffStandardMasterItem = {
  code: string;
  role: string;
  standardPerPatient: number;
  defaultSalary: number;
  description?: string;
};

export type CostTemplateMasterItem = {
  code: string;
  label: string;
  defaultValue: number;
  description?: string;
};