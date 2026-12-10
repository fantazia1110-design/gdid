export type ModuleCode =
  | 'control_plane'
  | 'dashboard'
  | 'formulations'
  | 'inventory'
  | 'costing'
  | 'manufacturing'
  | 'qc'
  | 'purchasing'
  | 'sales'
  | 'pos'
  | 'partners'
  | 'accounting'
  | 'reports'
  | 'courses'
  | 'settings'
  | 'sync'
  | 'updates'
  | 'backups'
  | 'users'
  | 'media'
  | 'audit';

export type PermissionAction =
  | 'view'
  | 'create'
  | 'edit'
  | 'delete'
  | 'approve'
  | 'print'
  | 'export'
  | 'discount'
  | 'issue'
  | 'cancel'
  | 'reports'
  | 'settings';

export type RoleCode =
  | 'super_admin'
  | 'company_admin'
  | 'accountant'
  | 'warehouse_keeper'
  | 'production_manager'
  | 'purchasing_manager'
  | 'sales_manager'
  | 'cashier'
  | 'employee';

export type PermissionMatrix = Partial<Record<ModuleCode, PermissionAction[]>>;

const ALL_ACTIONS: PermissionAction[] = [
  'view', 'create', 'edit', 'delete', 'approve', 'print', 'export', 'discount', 'issue', 'cancel', 'reports', 'settings',
];

const ALL_TENANT_MODULES: ModuleCode[] = [
  'dashboard', 'formulations', 'inventory', 'costing', 'manufacturing', 'qc',
  'purchasing', 'sales', 'pos', 'partners', 'accounting', 'reports', 'courses',
  'settings', 'sync', 'backups', 'users', 'media', 'audit',
];

function fullMatrix(modules: ModuleCode[]): PermissionMatrix {
  const m: PermissionMatrix = {};
  for (const mod of modules) m[mod] = [...ALL_ACTIONS];
  return m;
}

export interface RoleDefinition {
  code: RoleCode;
  nameAr: string;
  nameEn: string;
  nameFr: string;
  isSystem: boolean;
  permissions: PermissionMatrix;
}

export const SYSTEM_ROLES: RoleDefinition[] = [
  {
    code: 'super_admin',
    nameAr: 'المدير العام للمنصة',
    nameEn: 'Platform Super Admin',
    nameFr: 'Super Administrateur',
    isSystem: true,
    permissions: fullMatrix(['control_plane', 'updates', ...ALL_TENANT_MODULES]),
  },
  {
    code: 'company_admin',
    nameAr: 'مدير الشركة',
    nameEn: 'Company Admin',
    nameFr: 'Directeur de société',
    isSystem: true,
    permissions: fullMatrix(ALL_TENANT_MODULES),
  },
  {
    code: 'accountant',
    nameAr: 'المحاسب',
    nameEn: 'Accountant',
    nameFr: 'Comptable',
    isSystem: true,
    permissions: {
      dashboard: ['view', 'print'],
      accounting: ['view', 'create', 'edit', 'approve', 'print', 'export', 'cancel', 'reports'],
      sales: ['view', 'print', 'export', 'reports'],
      purchasing: ['view', 'approve', 'print', 'export', 'reports'],
      partners: ['view', 'create', 'edit', 'print', 'export'],
      costing: ['view', 'print', 'export'],
      inventory: ['view', 'reports', 'export'],
      reports: ['view', 'print', 'export', 'reports'],
      sync: ['view', 'create'],
      audit: ['view'],
    },
  },
  {
    code: 'warehouse_keeper',
    nameAr: 'أمين المخزن',
    nameEn: 'Warehouse Keeper',
    nameFr: 'Magasinier',
    isSystem: true,
    permissions: {
      dashboard: ['view'],
      inventory: ['view', 'create', 'edit', 'issue', 'print', 'export', 'reports'],
      manufacturing: ['view', 'issue', 'print'],
      purchasing: ['view', 'create', 'print'],
      qc: ['view', 'create'],
      media: ['view', 'create'],
      sync: ['view', 'create'],
    },
  },
  {
    code: 'production_manager',
    nameAr: 'مسؤول التصنيع',
    nameEn: 'Production Manager',
    nameFr: 'Responsable Production',
    isSystem: true,
    permissions: {
      dashboard: ['view'],
      formulations: ['view', 'create', 'edit', 'approve', 'print', 'export'],
      costing: ['view', 'create', 'edit', 'print', 'export'],
      manufacturing: ['view', 'create', 'edit', 'approve', 'issue', 'cancel', 'print', 'export', 'reports'],
      qc: ['view', 'create', 'edit', 'approve', 'print', 'export'],
      inventory: ['view', 'issue', 'print'],
      purchasing: ['view', 'create'],
      reports: ['view', 'print', 'export'],
      media: ['view', 'create'],
      sync: ['view', 'create'],
    },
  },
  {
    code: 'purchasing_manager',
    nameAr: 'مسؤول المشتريات',
    nameEn: 'Purchasing Manager',
    nameFr: 'Responsable Achats',
    isSystem: true,
    permissions: {
      dashboard: ['view'],
      purchasing: ['view', 'create', 'edit', 'approve', 'cancel', 'print', 'export', 'reports'],
      partners: ['view', 'create', 'edit', 'print', 'export'],
      inventory: ['view', 'create', 'print'],
      qc: ['view', 'create'],
      reports: ['view', 'print', 'export'],
      sync: ['view', 'create'],
    },
  },
  {
    code: 'sales_manager',
    nameAr: 'مسؤول المبيعات',
    nameEn: 'Sales Manager',
    nameFr: 'Responsable Ventes',
    isSystem: true,
    permissions: {
      dashboard: ['view'],
      sales: ['view', 'create', 'edit', 'approve', 'discount', 'cancel', 'print', 'export', 'reports'],
      pos: ['view', 'create', 'discount', 'print'],
      partners: ['view', 'create', 'edit', 'print', 'export'],
      inventory: ['view'],
      courses: ['view', 'create', 'edit'],
      reports: ['view', 'print', 'export'],
      sync: ['view', 'create'],
    },
  },
  {
    code: 'cashier',
    nameAr: 'الكاشير',
    nameEn: 'Cashier',
    nameFr: 'Caissier',
    isSystem: true,
    permissions: {
      dashboard: ['view'],
      pos: ['view', 'create', 'print'],
      sales: ['view', 'create', 'print'],
      partners: ['view', 'create'],
      inventory: ['view'],
      sync: ['view', 'create'],
    },
  },
  {
    code: 'employee',
    nameAr: 'موظف',
    nameEn: 'Employee',
    nameFr: 'Employé',
    isSystem: true,
    permissions: {
      dashboard: ['view'],
      formulations: ['view'],
      inventory: ['view'],
      courses: ['view'],
      sync: ['view'],
    },
  },
];

export function hasPermission(
  roleCode: string,
  module: ModuleCode,
  action: PermissionAction,
  customPermissions?: PermissionMatrix | null
): boolean {
  if (roleCode === 'super_admin') return true;
  if (customPermissions) {
    const allowed = customPermissions[module];
    if (allowed) return allowed.includes(action);
  }
  const role = SYSTEM_ROLES.find((r) => r.code === roleCode);
  if (!role) return false;
  const actions = role.permissions[module];
  return Boolean(actions && actions.includes(action));
}

export class AuthorizationError extends Error {
  public readonly statusCode = 403;
  public readonly code = 'FORBIDDEN';
  constructor(module: ModuleCode, action: PermissionAction, role: string) {
    super(`Permission denied: role '${role}' lacks '${action}' on module '${module}'`);
    this.name = 'AuthorizationError';
  }
}

export function assertPermission(
  roleCode: string,
  module: ModuleCode,
  action: PermissionAction,
  customPermissions?: PermissionMatrix | null
): void {
  if (!hasPermission(roleCode, module, action, customPermissions)) {
    throw new AuthorizationError(module, action, roleCode);
  }
}
