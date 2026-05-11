import type {
  AddonMasterItem,
  CostTemplateMasterItem,
  FeeMasterItem,
  StaffStandardMasterItem,
} from '../types/master';

const baseUrl = process.env.NEXT_PUBLIC_MASTER_BASE_URL?.replace(/\/+$|^\s+|\s+$/g, '') || '/mock-master';

const joinPath = (path: string) => {
  const normalizedBase = baseUrl.replace(/\/+$/u, '');
  const normalizedPath = path.replace(/^\/+/, '');
  return `${normalizedBase}/${normalizedPath}`;
};

const cache = {
  fee: null as FeeMasterItem[] | null,
  addon: null as AddonMasterItem[] | null,
  staff: null as StaffStandardMasterItem[] | null,
  cost: null as CostTemplateMasterItem[] | null,
};

async function fetchResource<T>(path: string): Promise<T> {
  const url = joinPath(path);
  const response = await fetch(url);

  if (!response.ok) {
    throw new Error(`Master fetch failed: ${response.status} ${response.statusText}`);
  }

  return response.json();
}

export async function fetchFeeMaster(): Promise<FeeMasterItem[]> {
  if (cache.fee) {
    return cache.fee;
  }
  cache.fee = await fetchResource<FeeMasterItem[]>('fee-master.json');
  return cache.fee;
}

export async function fetchAddonMaster(): Promise<AddonMasterItem[]> {
  if (cache.addon) {
    return cache.addon;
  }
  cache.addon = await fetchResource<AddonMasterItem[]>('addon-master.json');
  return cache.addon;
}

export async function fetchStaffStandardMaster(): Promise<StaffStandardMasterItem[]> {
  if (cache.staff) {
    return cache.staff;
  }
  cache.staff = await fetchResource<StaffStandardMasterItem[]>('staff-standard-master.json');
  return cache.staff;
}

export async function fetchCostTemplateMaster(): Promise<CostTemplateMasterItem[]> {
  if (cache.cost) {
    return cache.cost;
  }
  cache.cost = await fetchResource<CostTemplateMasterItem[]>('cost-template-master.json');
  return cache.cost;
}

export async function fetchAllMasters(): Promise<{
  feeMaster: FeeMasterItem[];
  addonMaster: AddonMasterItem[];
  staffStandardMaster: StaffStandardMasterItem[];
  costTemplateMaster: CostTemplateMasterItem[];
}> {
  const [feeMaster, addonMaster, staffStandardMaster, costTemplateMaster] = await Promise.all([
    fetchFeeMaster(),
    fetchAddonMaster(),
    fetchStaffStandardMaster(),
    fetchCostTemplateMaster(),
  ]);

  return {
    feeMaster,
    addonMaster,
    staffStandardMaster,
    costTemplateMaster,
  };
}
