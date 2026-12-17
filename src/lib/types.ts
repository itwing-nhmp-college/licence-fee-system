export type UserRoleName =
  | "Super Admin"
  | "Admin"
  | "Data Entry Operator"
  | "Report Viewer";

export type UserStatus = "ACTIVE" | "INACTIVE";
export type CategoryStatus = "ACTIVE" | "INACTIVE";
export type PaymentMethod = "Online" | "Bank";
export type TransactionStatus = "ACTIVE" | "VOID";

export type PermissionCode =
  | "dashboard:view"
  | "data_entry:create"
  | "data_entry:allow_duplicate_category"
  | "transactions:view"
  | "transactions:edit"
  | "transactions:void"
  | "categories:view"
  | "categories:manage"
  | "users:view"
  | "users:manage"
  | "reports:view"
  | "reports:export"
  | "audit:view"
  | "settings:manage";

export interface AuthenticatedUser {
  id: number;
  username: string;
  fullName: string;
  email: string;
  phoneNumber: string | null;
  roleId: number;
  roleName: UserRoleName;
  roleSlug: string;
  permissions: PermissionCode[];
  status: UserStatus;
  sessionJti: string;
}

export interface AuthenticatedDeveloper {
  id: string;
  username: string;
  fullName: string;
  email: string | null;
  sessionJti: string;
}

export interface SafeDbConfig {
  host: string;
  port: number;
  database: string;
  user: string;
  hasPassword: boolean;
  configured: boolean;
  lastTestedAt: string | null;
  lastTestStatus: "SUCCESS" | "FAILED" | "UNTESTED";
  lastTestMessage: string | null;
  updatedAt: string | null;
}

export interface SafeGoogleDriveConfig {
  configured: boolean;
  connected: boolean;
  folderUrlOrId: string;
  folderId: string;
  folderName: string | null;
  clientId: string;
  hasClientSecret: boolean;
  hasRefreshToken: boolean;
  connectedEmail: string | null;
  dailyEnabled: boolean;
  dailyTime: string;
  retentionCount: number;
  mysqldumpPath: string | null;
  lastBackupAt: string | null;
  lastBackupStatus: "SUCCESS" | "FAILED" | "NEVER";
  lastBackupMessage: string | null;
  updatedAt: string | null;
}

export interface ApiErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export interface ApiSuccessResponse<T> {
  success: true;
  data: T;
  message?: string;
}

export interface LicenceCategoryRecord {
  id: number;
  categoryName: string;
  feeAmount: number;
  description: string | null;
  status: CategoryStatus;
  createdBy: number | null;
  createdByName: string | null;
  updatedBy: number | null;
  updatedByName: string | null;
  createdAt: string;
  updatedAt: string;
  transactionCount?: number;
}

export interface FeeTransactionRecord {
  id: number;
  receiptNo: string;
  applicantId: number;
  applicantName: string;
  cnic: string;
  licenceCategoryId: number;
  categoryNameSnapshot: string;
  feeAmount: number;
  challanNumber: string;
  paymentMethod: PaymentMethod;
  transactionDate: string;
  enteredBy: number;
  enteredByName: string;
  enteredByUsername: string;
  status: TransactionStatus;
  cancelledBy: number | null;
  cancelledByName: string | null;
  cancelledAt: string | null;
  cancellationReason: string | null;
  updatedBy: number | null;
  createdAt: string;
  updatedAt: string;
}
