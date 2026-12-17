import mysql, { type RowDataPacket } from "mysql2/promise";
import {
  getResolvedDbConnectionParams,
  getStoredEncryptedPassword,
  listAllDevelopersForSync,
} from "../config-vault";
import { resetPool } from "./pool";
import type { PermissionCode, UserRoleName } from "../types";

const TABLE_STATEMENTS: string[] = [
  `CREATE TABLE IF NOT EXISTS developers (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT,
    external_id VARCHAR(64) NOT NULL,
    username VARCHAR(80) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    full_name VARCHAR(120) NOT NULL,
    email VARCHAR(120) NULL,
    is_active TINYINT(1) NOT NULL DEFAULT 1,
    last_login_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_developers_external_id (external_id),
    UNIQUE KEY uq_developers_username (username)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS database_configurations (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT,
    config_name VARCHAR(80) NOT NULL DEFAULT 'primary',
    db_host VARCHAR(255) NOT NULL,
    db_port INT UNSIGNED NOT NULL DEFAULT 3306,
    db_name VARCHAR(64) NOT NULL,
    db_user VARCHAR(100) NOT NULL,
    encrypted_password TEXT NOT NULL,
    is_active TINYINT(1) NOT NULL DEFAULT 1,
    last_tested_at DATETIME NULL,
    last_test_status ENUM('SUCCESS', 'FAILED', 'UNTESTED') NOT NULL DEFAULT 'UNTESTED',
    last_test_message VARCHAR(500) NULL,
    updated_by_developer_id INT UNSIGNED NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_db_config_name (config_name),
    KEY idx_db_config_dev (updated_by_developer_id),
    CONSTRAINT fk_db_config_developer FOREIGN KEY (updated_by_developer_id) REFERENCES developers (id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS roles (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT,
    name VARCHAR(60) NOT NULL,
    slug VARCHAR(60) NOT NULL,
    description VARCHAR(255) NULL,
    is_system TINYINT(1) NOT NULL DEFAULT 1,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_roles_name (name),
    UNIQUE KEY uq_roles_slug (slug)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS permissions (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT,
    code VARCHAR(80) NOT NULL,
    name VARCHAR(120) NOT NULL,
    module VARCHAR(60) NOT NULL,
    description VARCHAR(255) NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uq_permissions_code (code)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS role_permissions (
    role_id INT UNSIGNED NOT NULL,
    permission_id INT UNSIGNED NOT NULL,
    PRIMARY KEY (role_id, permission_id),
    CONSTRAINT fk_rp_role FOREIGN KEY (role_id) REFERENCES roles (id) ON DELETE CASCADE,
    CONSTRAINT fk_rp_permission FOREIGN KEY (permission_id) REFERENCES permissions (id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS users (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT,
    full_name VARCHAR(120) NOT NULL,
    username VARCHAR(60) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    email VARCHAR(120) NOT NULL,
    phone_number VARCHAR(30) NULL,
    role_id INT UNSIGNED NOT NULL,
    status ENUM('ACTIVE', 'INACTIVE') NOT NULL DEFAULT 'ACTIVE',
    is_deleted TINYINT(1) NOT NULL DEFAULT 0,
    deleted_marker BIGINT UNSIGNED NOT NULL DEFAULT 0,
    deleted_at DATETIME NULL,
    deleted_by INT UNSIGNED NULL,
    created_by INT UNSIGNED NULL,
    updated_by INT UNSIGNED NULL,
    last_login_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_users_username_active (username, deleted_marker),
    KEY idx_users_status (status, is_deleted),
    KEY idx_users_role (role_id),
    KEY idx_users_email (email),
    CONSTRAINT fk_users_role FOREIGN KEY (role_id) REFERENCES roles (id),
    CONSTRAINT fk_users_created_by FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL,
    CONSTRAINT fk_users_updated_by FOREIGN KEY (updated_by) REFERENCES users (id) ON DELETE SET NULL,
    CONSTRAINT fk_users_deleted_by FOREIGN KEY (deleted_by) REFERENCES users (id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS password_reset_tokens (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT,
    user_id INT UNSIGNED NOT NULL,
    token_hash CHAR(64) NOT NULL,
    expires_at DATETIME NOT NULL,
    used_at DATETIME NULL,
    created_by_user_id INT UNSIGNED NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_prt_token_hash (token_hash),
    KEY idx_prt_user (user_id),
    CONSTRAINT fk_prt_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS applicants (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT,
    cnic VARCHAR(15) NOT NULL,
    cnic_digits CHAR(13) NOT NULL,
    full_name VARCHAR(120) NOT NULL,
    created_by INT UNSIGNED NULL,
    updated_by INT UNSIGNED NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_applicants_cnic (cnic),
    UNIQUE KEY uq_applicants_cnic_digits (cnic_digits),
    KEY idx_applicants_name (full_name),
    CONSTRAINT fk_applicants_created_by FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL,
    CONSTRAINT fk_applicants_updated_by FOREIGN KEY (updated_by) REFERENCES users (id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS licence_categories (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT,
    category_name VARCHAR(120) NOT NULL,
    fee_amount DECIMAL(12, 2) NOT NULL,
    description TEXT NULL,
    status ENUM('ACTIVE', 'INACTIVE') NOT NULL DEFAULT 'ACTIVE',
    is_deleted TINYINT(1) NOT NULL DEFAULT 0,
    deleted_marker BIGINT UNSIGNED NOT NULL DEFAULT 0,
    deleted_at DATETIME NULL,
    created_by INT UNSIGNED NULL,
    updated_by INT UNSIGNED NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_categories_name_active (category_name, deleted_marker),
    KEY idx_categories_status (status, is_deleted),
    CONSTRAINT fk_categories_created_by FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL,
    CONSTRAINT fk_categories_updated_by FOREIGN KEY (updated_by) REFERENCES users (id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS fee_transactions (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT,
    receipt_no VARCHAR(40) NOT NULL,
    submission_id VARCHAR(80) NULL,
    applicant_id INT UNSIGNED NOT NULL,
    licence_category_id INT UNSIGNED NOT NULL,
    category_name_snapshot VARCHAR(120) NOT NULL,
    fee_amount DECIMAL(12, 2) NOT NULL,
    challan_number VARCHAR(60) NOT NULL,
    payment_method ENUM('Online', 'Bank') NOT NULL,
    transaction_date DATETIME NOT NULL,
    entered_by INT UNSIGNED NOT NULL,
    status ENUM('ACTIVE', 'VOID') NOT NULL DEFAULT 'ACTIVE',
    cancelled_by INT UNSIGNED NULL,
    cancelled_at DATETIME NULL,
    cancellation_reason TEXT NULL,
    updated_by INT UNSIGNED NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_ft_receipt (receipt_no),
    KEY idx_ft_submission (submission_id),
    KEY idx_ft_applicant (applicant_id),
    KEY idx_ft_category (licence_category_id),
    KEY idx_ft_challan (challan_number),
    KEY idx_ft_method (payment_method),
    KEY idx_ft_date_status (transaction_date, status),
    KEY idx_ft_entered_by (entered_by),
    CONSTRAINT fk_ft_applicant FOREIGN KEY (applicant_id) REFERENCES applicants (id),
    CONSTRAINT fk_ft_category FOREIGN KEY (licence_category_id) REFERENCES licence_categories (id),
    CONSTRAINT fk_ft_entered_by FOREIGN KEY (entered_by) REFERENCES users (id),
    CONSTRAINT fk_ft_cancelled_by FOREIGN KEY (cancelled_by) REFERENCES users (id) ON DELETE SET NULL,
    CONSTRAINT fk_ft_updated_by FOREIGN KEY (updated_by) REFERENCES users (id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS transaction_audit_logs (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT,
    transaction_id INT UNSIGNED NOT NULL,
    action ENUM('CREATE', 'UPDATE', 'VOID', 'RESTORE') NOT NULL,
    performed_by INT UNSIGNED NOT NULL,
    reason TEXT NULL,
    old_values JSON NULL,
    new_values JSON NULL,
    ip_address VARCHAR(64) NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_tal_tx (transaction_id),
    KEY idx_tal_user (performed_by),
    KEY idx_tal_created (created_at),
    CONSTRAINT fk_tal_tx FOREIGN KEY (transaction_id) REFERENCES fee_transactions (id) ON DELETE CASCADE,
    CONSTRAINT fk_tal_user FOREIGN KEY (performed_by) REFERENCES users (id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS user_activity_logs (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT,
    user_id INT UNSIGNED NULL,
    actor_type ENUM('USER', 'DEVELOPER', 'SYSTEM') NOT NULL DEFAULT 'USER',
    action VARCHAR(80) NOT NULL,
    entity_type VARCHAR(80) NULL,
    entity_id VARCHAR(64) NULL,
    description TEXT NULL,
    metadata JSON NULL,
    ip_address VARCHAR(64) NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_ual_user (user_id),
    KEY idx_ual_action (action),
    KEY idx_ual_created (created_at),
    CONSTRAINT fk_ual_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS login_history (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT,
    user_id INT UNSIGNED NULL,
    developer_id INT UNSIGNED NULL,
    actor_type ENUM('USER', 'DEVELOPER') NOT NULL DEFAULT 'USER',
    username_attempted VARCHAR(100) NOT NULL,
    status ENUM('SUCCESS', 'FAILED', 'LOCKED', 'INACTIVE') NOT NULL,
    failure_reason VARCHAR(255) NULL,
    ip_address VARCHAR(64) NULL,
    user_agent VARCHAR(255) NULL,
    session_jti VARCHAR(64) NULL,
    login_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    logout_at DATETIME NULL,
    PRIMARY KEY (id),
    KEY idx_lh_user (user_id),
    KEY idx_lh_dev (developer_id),
    KEY idx_lh_session (session_jti),
    KEY idx_lh_login_at (login_at),
    CONSTRAINT fk_lh_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE SET NULL,
    CONSTRAINT fk_lh_dev FOREIGN KEY (developer_id) REFERENCES developers (id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS system_settings (
    setting_key VARCHAR(100) NOT NULL,
    setting_value TEXT NOT NULL,
    description VARCHAR(255) NULL,
    updated_by INT UNSIGNED NULL,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (setting_key),
    CONSTRAINT fk_ss_updated_by FOREIGN KEY (updated_by) REFERENCES users (id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS backup_logs (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT,
    trigger_type ENUM('MANUAL', 'DAILY_AUTO', 'CLI') NOT NULL DEFAULT 'MANUAL',
    file_name VARCHAR(200) NOT NULL,
    file_size_bytes BIGINT UNSIGNED NOT NULL DEFAULT 0,
    drive_folder_id VARCHAR(120) NOT NULL,
    drive_file_id VARCHAR(160) NULL,
    drive_web_view_link VARCHAR(500) NULL,
    status ENUM('SUCCESS', 'FAILED') NOT NULL,
    error_message TEXT NULL,
    triggered_by_developer VARCHAR(80) NULL,
    started_at DATETIME NOT NULL,
    completed_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_bl_status (status),
    KEY idx_bl_created (created_at)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
];

const ROLES: { name: UserRoleName; slug: string; description: string }[] = [
  {
    name: "Super Admin",
    slug: "super_admin",
    description: "Full administrative access across users, categories, transactions, reports, and system settings.",
  },
  {
    name: "Admin",
    slug: "admin",
    description: "Manages licence categories, users, transactions (including edit/void), and all reports.",
  },
  {
    name: "Data Entry Operator",
    slug: "data_entry_operator",
    description: "Creates licence fee entries, looks up applicants by CNIC, and views basic collection summaries.",
  },
  {
    name: "Report Viewer",
    slug: "report_viewer",
    description: "Read-only access to dashboard, transaction register, and financial/audit reports.",
  },
];

const PERMISSIONS: { code: PermissionCode; name: string; module: string; description: string }[] = [
  { code: "dashboard:view", name: "View Dashboard", module: "Dashboard", description: "View analytics and collection KPIs" },
  { code: "data_entry:create", name: "Create Fee Entries", module: "Data Entry", description: "Submit applicant licence fee entries" },
  { code: "data_entry:allow_duplicate_category", name: "Allow Duplicate Categories", module: "Data Entry", description: "Permit duplicate licence categories in one submission" },
  { code: "transactions:view", name: "View Transactions", module: "Transactions", description: "Browse and search fee transactions" },
  { code: "transactions:edit", name: "Edit Transactions", module: "Transactions", description: "Modify existing transaction details with audit trail" },
  { code: "transactions:void", name: "Cancel/Void Transactions", module: "Transactions", description: "Void financial transactions with mandatory reason" },
  { code: "categories:view", name: "View Licence Categories", module: "Categories", description: "View licence categories and fees" },
  { code: "categories:manage", name: "Manage Licence Categories", module: "Categories", description: "Create, edit, activate/deactivate, soft-delete categories" },
  { code: "users:view", name: "View Users", module: "Users", description: "View user directory and user activity" },
  { code: "users:manage", name: "Manage Users", module: "Users", description: "Create, edit, reset passwords, activate/deactivate, soft-delete users" },
  { code: "reports:view", name: "View Reports", module: "Reports", description: "Access collection and performance reports" },
  { code: "reports:export", name: "Export Reports", module: "Reports", description: "Export reports to Excel and PDF" },
  { code: "audit:view", name: "View Audit Trails", module: "Audit", description: "Access transaction audit and login history reports" },
  { code: "settings:manage", name: "Manage System Settings", module: "Settings", description: "Update organization and system-wide settings" },
];

const ROLE_PERMISSION_MAP: Record<UserRoleName, PermissionCode[]> = {
  "Super Admin": PERMISSIONS.map((p) => p.code),
  Admin: [
    "dashboard:view",
    "data_entry:create",
    "data_entry:allow_duplicate_category",
    "transactions:view",
    "transactions:edit",
    "transactions:void",
    "categories:view",
    "categories:manage",
    "users:view",
    "users:manage",
    "reports:view",
    "reports:export",
    "audit:view",
  ],
  "Data Entry Operator": [
    "dashboard:view",
    "data_entry:create",
    "transactions:view",
    "categories:view",
    "reports:view",
    "reports:export",
  ],
  "Report Viewer": [
    "dashboard:view",
    "transactions:view",
    "categories:view",
    "reports:view",
    "reports:export",
    "audit:view",
  ],
};

const DEFAULT_SETTINGS: { key: string; value: string; description: string }[] = [
  {
    key: "organization_name",
    value: process.env.ORG_NAME || "DLA  Sheikhupura",
    description: "Organization header printed on receipts and reports",
  },
  {
    key: "organization_subtitle",
    value: "Licence Fee Collection Management System",
    description: "Subtitle printed on official reports",
  },
  {
    key: "currency_symbol",
    value: "Rs.",
    description: "Display currency prefix",
  },
  {
    key: "allow_admin_duplicate_categories",
    value: "true",
    description: "Allow authorized administrators to permit duplicate categories per submission",
  },
];

export async function initializeDatabase(overrideParams?: {
  host: string;
  port: number;
  database: string;
  user: string;
  password: string;
}): Promise<{
  success: boolean;
  database: string;
  tablesCreatedOrVerified: number;
  message: string;
}> {
  const params = overrideParams ?? getResolvedDbConnectionParams();

  if (!/^[a-zA-Z0-9_]+$/.test(params.database)) {
    throw new Error("Invalid database name.");
  }

  const rootConn = await mysql.createConnection({
    host: params.host,
    port: params.port,
    user: params.user,
    password: params.password,
    charset: "utf8mb4",
  });

  try {
    await rootConn.query(
      `CREATE DATABASE IF NOT EXISTS \`${params.database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
    );
    await rootConn.changeUser({ database: params.database });

    for (const stmt of TABLE_STATEMENTS) {
      await rootConn.query(stmt);
    }

    // Seed roles
    for (const role of ROLES) {
      await rootConn.query(
        `INSERT INTO roles (name, slug, description, is_system)
         VALUES (?, ?, ?, 1)
         ON DUPLICATE KEY UPDATE description = VALUES(description)`,
        [role.name, role.slug, role.description]
      );
    }

    // Seed permissions
    for (const perm of PERMISSIONS) {
      await rootConn.query(
        `INSERT INTO permissions (code, name, module, description)
         VALUES (?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE name = VALUES(name), module = VALUES(module), description = VALUES(description)`,
        [perm.code, perm.name, perm.module, perm.description]
      );
    }

    // Seed role_permissions
    const [roleRows] = await rootConn.query<RowDataPacket[]>("SELECT id, name FROM roles");
    const [permRows] = await rootConn.query<RowDataPacket[]>("SELECT id, code FROM permissions");

    const roleIdByName = new Map<string, number>();
    for (const r of roleRows) roleIdByName.set(String(r.name), Number(r.id));

    const permIdByCode = new Map<string, number>();
    for (const p of permRows) permIdByCode.set(String(p.code), Number(p.id));

    for (const [roleName, permCodes] of Object.entries(ROLE_PERMISSION_MAP)) {
      const roleId = roleIdByName.get(roleName);
      if (!roleId) continue;
      for (const code of permCodes) {
        const permId = permIdByCode.get(code);
        if (!permId) continue;
        await rootConn.query(
          `INSERT IGNORE INTO role_permissions (role_id, permission_id) VALUES (?, ?)`,
          [roleId, permId]
        );
      }
    }

    // Seed default system settings
    for (const setting of DEFAULT_SETTINGS) {
      await rootConn.query(
        `INSERT IGNORE INTO system_settings (setting_key, setting_value, description)
         VALUES (?, ?, ?)`,
        [setting.key, setting.value, setting.description]
      );
    }

    // Sync developer accounts from encrypted vault into MySQL developers table
    const devs = listAllDevelopersForSync();
    let lastDevDbId: number | null = null;
    for (const dev of devs) {
      await rootConn.query(
        `INSERT INTO developers (external_id, username, password_hash, full_name, email, is_active, last_login_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           password_hash = VALUES(password_hash),
           full_name = VALUES(full_name),
           email = VALUES(email),
           is_active = VALUES(is_active)`,
        [
          dev.id,
          dev.username,
          dev.passwordHash,
          dev.fullName,
          dev.email,
          dev.isActive ? 1 : 0,
          dev.lastLoginAt ? dev.lastLoginAt.slice(0, 19).replace("T", " ") : null,
        ]
      );
      const [devRow] = await rootConn.query<RowDataPacket[]>(
        "SELECT id FROM developers WHERE external_id = ?",
        [dev.id]
      );
      if (devRow[0]) {
        lastDevDbId = Number(devRow[0].id);
      }
    }

    // Sync primary database configuration metadata (with encrypted password only)
    const encPwd = getStoredEncryptedPassword();
    await rootConn.query(
      `INSERT INTO database_configurations
        (config_name, db_host, db_port, db_name, db_user, encrypted_password, is_active, last_tested_at, last_test_status, last_test_message, updated_by_developer_id)
       VALUES ('primary', ?, ?, ?, ?, ?, 1, NOW(), 'SUCCESS', 'Initialized tables successfully', ?)
       ON DUPLICATE KEY UPDATE
         db_host = VALUES(db_host),
         db_port = VALUES(db_port),
         db_name = VALUES(db_name),
         db_user = VALUES(db_user),
         encrypted_password = IF(VALUES(encrypted_password) = '', encrypted_password, VALUES(encrypted_password)),
         last_tested_at = NOW(),
         last_test_status = 'SUCCESS',
         last_test_message = 'Initialized tables successfully',
         updated_by_developer_id = VALUES(updated_by_developer_id)`,
      [params.host, params.port, params.database, params.user, encPwd, lastDevDbId]
    );

    await resetPool();

    return {
      success: true,
      database: params.database,
      tablesCreatedOrVerified: TABLE_STATEMENTS.length,
      message: `Database '${params.database}' initialized with ${TABLE_STATEMENTS.length} tables, roles, permissions, and default settings.`,
    };
  } finally {
    await rootConn.end().catch(() => {});
  }
}
