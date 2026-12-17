import type { RowDataPacket } from "mysql2/promise";
import { dbQuery } from "@/lib/db/pool";

export async function getDailyCollectionReport(date: string) {
  const rows = await dbQuery<RowDataPacket[]>(
    `SELECT ft.id, ft.receipt_no, ft.applicant_id, a.full_name AS applicant_name, a.cnic,
            ft.licence_category_id, ft.category_name_snapshot, ft.fee_amount,
            ft.challan_number, ft.payment_method, ft.transaction_date,
            u.full_name AS entered_by_name, u.username AS entered_by_username
     FROM fee_transactions ft
     INNER JOIN applicants a ON a.id = ft.applicant_id
     INNER JOIN users u ON u.id = ft.entered_by
     WHERE ft.status = 'ACTIVE' AND DATE(ft.transaction_date) = ?
     ORDER BY ft.category_name_snapshot ASC, ft.id ASC`,
    [date]
  );

  const groupsMap = new Map<
    string,
    {
      categoryName: string;
      rows: RowDataPacket[];
      categoryTotal: number;
      transactionCount: number;
    }
  >();

  const uniqueApplicants = new Set<number>();
  let totalOnlineCollection = 0;
  let totalBankCollection = 0;
  let grandTotalCollection = 0;

  for (const row of rows) {
    const catName = String(row.category_name_snapshot);
    const amount = Number(row.fee_amount);
    uniqueApplicants.add(Number(row.applicant_id));
    grandTotalCollection += amount;
    if (row.payment_method === "Online") {
      totalOnlineCollection += amount;
    } else {
      totalBankCollection += amount;
    }

    if (!groupsMap.has(catName)) {
      groupsMap.set(catName, {
        categoryName: catName,
        rows: [],
        categoryTotal: 0,
        transactionCount: 0,
      });
    }
    const group = groupsMap.get(catName)!;
    group.rows.push(row);
    group.categoryTotal = Number((group.categoryTotal + amount).toFixed(2));
    group.transactionCount += 1;
  }

  return {
    date,
    groups: Array.from(groupsMap.values()),
    summary: {
      totalApplicants: uniqueApplicants.size,
      totalTransactions: rows.length,
      totalOnlineCollection: Number(totalOnlineCollection.toFixed(2)),
      totalBankCollection: Number(totalBankCollection.toFixed(2)),
      grandTotalCollection: Number(grandTotalCollection.toFixed(2)),
    },
  };
}

export async function getDateRangeCollectionReport(params: {
  fromDate: string;
  toDate: string;
  categoryId?: number | null;
  paymentMethod?: string;
  enteredBy?: number | null;
  challanNumber?: string;
  cnic?: string;
  search?: string;
  sortBy?: string;
  sortDir?: "asc" | "desc";
  page?: number;
  pageSize?: number;
  exportAll?: boolean;
}) {
  const where: string[] = ["ft.status = 'ACTIVE'", "DATE(ft.transaction_date) BETWEEN ? AND ?"];
  const args: unknown[] = [params.fromDate, params.toDate];

  if (params.categoryId) {
    where.push("ft.licence_category_id = ?");
    args.push(params.categoryId);
  }
  if (params.paymentMethod === "Online" || params.paymentMethod === "Bank") {
    where.push("ft.payment_method = ?");
    args.push(params.paymentMethod);
  }
  if (params.enteredBy) {
    where.push("ft.entered_by = ?");
    args.push(params.enteredBy);
  }
  if (params.challanNumber && params.challanNumber.trim()) {
    where.push("ft.challan_number LIKE ?");
    args.push(`%${params.challanNumber.trim()}%`);
  }
  if (params.cnic && params.cnic.trim()) {
    const clean = params.cnic.trim().replace(/-/g, "");
    where.push("(a.cnic LIKE ? OR a.cnic_digits LIKE ?)");
    args.push(`%${params.cnic.trim()}%`, `%${clean}%`);
  }
  if (params.search && params.search.trim()) {
    const q = `%${params.search.trim()}%`;
    where.push(
      "(a.full_name LIKE ? OR a.cnic LIKE ? OR ft.challan_number LIKE ? OR ft.category_name_snapshot LIKE ? OR u.full_name LIKE ?)"
    );
    args.push(q, q, q, q, q);
  }

  const whereSql = where.join(" AND ");

  const sortColMap: Record<string, string> = {
    transaction_date: "ft.transaction_date",
    applicant_name: "a.full_name",
    cnic: "a.cnic",
    category_name_snapshot: "ft.category_name_snapshot",
    challan_number: "ft.challan_number",
    fee_amount: "ft.fee_amount",
    payment_method: "ft.payment_method",
    entered_by_name: "u.full_name",
  };
  const sortCol = sortColMap[params.sortBy || "transaction_date"] || "ft.transaction_date";
  const sortDir = params.sortDir === "asc" ? "ASC" : "DESC";

  const summaryRows = await dbQuery<RowDataPacket[]>(
    `SELECT COUNT(*) AS total_transactions,
            COUNT(DISTINCT ft.applicant_id) AS total_applicants,
            COALESCE(SUM(ft.fee_amount), 0) AS total_collection,
            COALESCE(SUM(CASE WHEN ft.payment_method = 'Online' THEN ft.fee_amount ELSE 0 END), 0) AS online_collection,
            COALESCE(SUM(CASE WHEN ft.payment_method = 'Bank' THEN ft.fee_amount ELSE 0 END), 0) AS bank_collection
     FROM fee_transactions ft
     INNER JOIN applicants a ON a.id = ft.applicant_id
     INNER JOIN users u ON u.id = ft.entered_by
     WHERE ${whereSql}`,
    args
  );

  const categorySummary = await dbQuery<RowDataPacket[]>(
    `SELECT ft.category_name_snapshot AS category_name,
            COUNT(*) AS tx_count,
            COALESCE(SUM(ft.fee_amount), 0) AS total_amount
     FROM fee_transactions ft
     INNER JOIN applicants a ON a.id = ft.applicant_id
     INNER JOIN users u ON u.id = ft.entered_by
     WHERE ${whereSql}
     GROUP BY ft.category_name_snapshot
     ORDER BY total_amount DESC`,
    args
  );

  const page = Math.max(1, params.page || 1);
  const pageSize = Math.min(200, Math.max(1, params.pageSize || 25));
  const offset = (page - 1) * pageSize;

  const limitSql = params.exportAll ? "" : "LIMIT ? OFFSET ?";
  const queryArgs = params.exportAll ? args : [...args, pageSize, offset];

  const rows = await dbQuery<RowDataPacket[]>(
    `SELECT ft.id, ft.receipt_no, ft.transaction_date, a.full_name AS applicant_name, a.cnic,
            ft.category_name_snapshot, ft.challan_number, ft.fee_amount, ft.payment_method,
            u.full_name AS entered_by_name, u.username AS entered_by_username
     FROM fee_transactions ft
     INNER JOIN applicants a ON a.id = ft.applicant_id
     INNER JOIN users u ON u.id = ft.entered_by
     WHERE ${whereSql}
     ORDER BY ${sortCol} ${sortDir}, ft.id ${sortDir}
     ${limitSql}`,
    queryArgs
  );

  const s = summaryRows[0] || {};
  const total = Number(s.total_transactions || 0);

  return {
    items: rows,
    summary: {
      totalCollection: Number(s.total_collection || 0),
      totalTransactions: total,
      totalApplicants: Number(s.total_applicants || 0),
      onlineCollection: Number(s.online_collection || 0),
      bankCollection: Number(s.bank_collection || 0),
      categoryWiseCollection: categorySummary,
    },
    pagination: {
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    },
  };
}

export async function getUserPerformanceReport(params: {
  fromDate: string;
  toDate: string;
  userId?: number | null;
  categoryId?: number | null;
}) {
  const userWhere: string[] = ["u.is_deleted = 0"];
  const userArgs: unknown[] = [];
  if (params.userId) {
    userWhere.push("u.id = ?");
    userArgs.push(params.userId);
  }

  const txJoinFilter: string[] = [
    "ft.entered_by = u.id",
    "ft.status = 'ACTIVE'",
    "DATE(ft.transaction_date) BETWEEN ? AND ?",
  ];
  const txArgs: unknown[] = [params.fromDate, params.toDate];
  if (params.categoryId) {
    txJoinFilter.push("ft.licence_category_id = ?");
    txArgs.push(params.categoryId);
  }

  const performanceRows = await dbQuery<RowDataPacket[]>(
    `SELECT u.id AS user_id, u.full_name AS user_name, u.username, r.name AS role_name, u.status,
            COUNT(DISTINCT ft.applicant_id) AS total_applicants_entered,
            COUNT(ft.id) AS total_fee_transactions,
            SUM(CASE WHEN LOWER(ft.category_name_snapshot) LIKE '%learner%' THEN 1 ELSE 0 END) AS learner_licence_entries,
            SUM(CASE WHEN LOWER(ft.category_name_snapshot) LIKE '%renewal%' THEN 1 ELSE 0 END) AS renewal_licence_entries,
            SUM(CASE WHEN ft.id IS NOT NULL AND LOWER(ft.category_name_snapshot) NOT LIKE '%learner%' AND LOWER(ft.category_name_snapshot) NOT LIKE '%renewal%' THEN 1 ELSE 0 END) AS other_category_entries,
            COALESCE(SUM(ft.fee_amount), 0) AS total_fee_collected,
            COALESCE(SUM(CASE WHEN ft.payment_method = 'Online' THEN ft.fee_amount ELSE 0 END), 0) AS online_collection,
            COALESCE(SUM(CASE WHEN ft.payment_method = 'Bank' THEN ft.fee_amount ELSE 0 END), 0) AS bank_collection,
            MAX(ft.transaction_date) AS last_entry_date
     FROM users u
     INNER JOIN roles r ON r.id = u.role_id
     LEFT JOIN fee_transactions ft ON ${txJoinFilter.join(" AND ")}
     WHERE ${userWhere.join(" AND ")}
     GROUP BY u.id, u.full_name, u.username, r.name, u.status
     ORDER BY total_fee_collected DESC, total_fee_transactions DESC`,
    [...txArgs, ...userArgs]
  );

  // User Activity & Login Summary for same date range
  const actWhere: string[] = ["u.is_deleted = 0"];
  const actArgs: unknown[] = [
    params.fromDate,
    params.toDate,
    params.fromDate,
    params.toDate,
    params.fromDate,
    params.toDate,
  ];
  if (params.userId) {
    actWhere.push("u.id = ?");
    actArgs.push(params.userId);
  }

  const activitySummary = await dbQuery<RowDataPacket[]>(
    `SELECT u.id AS user_id, u.full_name AS user_name, u.username,
            (SELECT MAX(lh.login_at) FROM login_history lh WHERE lh.user_id = u.id AND lh.status = 'SUCCESS') AS last_login_at,
            (SELECT MAX(lh.logout_at) FROM login_history lh WHERE lh.user_id = u.id) AS last_logout_at,
            (SELECT COUNT(*) FROM fee_transactions ft WHERE ft.entered_by = u.id AND DATE(ft.transaction_date) BETWEEN ? AND ?) AS total_entries,
            (SELECT COUNT(*) FROM transaction_audit_logs tal WHERE tal.performed_by = u.id AND tal.action = 'UPDATE' AND DATE(tal.created_at) BETWEEN ? AND ?) AS updated_records,
            (SELECT COUNT(*) FROM transaction_audit_logs tal WHERE tal.performed_by = u.id AND tal.action = 'VOID' AND DATE(tal.created_at) BETWEEN ? AND ?) AS voided_records,
            (SELECT MAX(ual.created_at) FROM user_activity_logs ual WHERE ual.user_id = u.id) AS last_activity_at
     FROM users u
     WHERE ${actWhere.join(" AND ")}
     ORDER BY u.full_name ASC`,
    actArgs
  );

  const loginWhere: string[] = ["DATE(lh.login_at) BETWEEN ? AND ?"];
  const loginArgs: unknown[] = [params.fromDate, params.toDate];
  if (params.userId) {
    loginWhere.push("lh.user_id = ?");
    loginArgs.push(params.userId);
  }

  const loginSessions = await dbQuery<RowDataPacket[]>(
    `SELECT lh.id, lh.user_id, COALESCE(u.full_name, lh.username_attempted) AS user_name,
            lh.username_attempted, lh.status, lh.failure_reason, lh.ip_address, lh.login_at, lh.logout_at
     FROM login_history lh
     LEFT JOIN users u ON u.id = lh.user_id
     WHERE ${loginWhere.join(" AND ")}
     ORDER BY lh.login_at DESC
     LIMIT 100`,
    loginArgs
  );

  return {
    performance: performanceRows,
    activitySummary,
    loginSessions,
  };
}

export async function getAdditionalReport(params: {
  reportType: string;
  fromDate: string;
  toDate: string;
  search?: string;
  categoryId?: number | null;
  userId?: number | null;
  paymentMethod?: string;
}) {
  const { reportType, fromDate, toDate, search, categoryId, userId, paymentMethod } = params;

  switch (reportType) {
    case "category-wise": {
      const rows = await dbQuery<RowDataPacket[]>(
        `SELECT ft.category_name_snapshot AS category_name,
                COUNT(*) AS transaction_count,
                COUNT(DISTINCT ft.applicant_id) AS applicant_count,
                COALESCE(SUM(CASE WHEN ft.payment_method = 'Online' THEN ft.fee_amount ELSE 0 END), 0) AS online_amount,
                COALESCE(SUM(CASE WHEN ft.payment_method = 'Bank' THEN ft.fee_amount ELSE 0 END), 0) AS bank_amount,
                COALESCE(SUM(ft.fee_amount), 0) AS total_amount
         FROM fee_transactions ft
         WHERE ft.status = 'ACTIVE' AND DATE(ft.transaction_date) BETWEEN ? AND ?
         ${search ? "AND ft.category_name_snapshot LIKE ?" : ""}
         GROUP BY ft.category_name_snapshot
         ORDER BY total_amount DESC`,
        search ? [fromDate, toDate, `%${search}%`] : [fromDate, toDate]
      );
      return { reportType, rows };
    }

    case "payment-method": {
      const rows = await dbQuery<RowDataPacket[]>(
        `SELECT ft.payment_method,
                DATE_FORMAT(DATE(ft.transaction_date), '%Y-%m-%d') AS tx_date,
                COUNT(*) AS transaction_count,
                COUNT(DISTINCT ft.applicant_id) AS applicant_count,
                COALESCE(SUM(ft.fee_amount), 0) AS total_amount
         FROM fee_transactions ft
         WHERE ft.status = 'ACTIVE' AND DATE(ft.transaction_date) BETWEEN ? AND ?
         ${paymentMethod === "Online" || paymentMethod === "Bank" ? "AND ft.payment_method = ?" : ""}
         GROUP BY ft.payment_method, DATE(ft.transaction_date)
         ORDER BY tx_date DESC, ft.payment_method ASC`,
        paymentMethod === "Online" || paymentMethod === "Bank"
          ? [fromDate, toDate, paymentMethod]
          : [fromDate, toDate]
      );
      return { reportType, rows };
    }

    case "user-wise": {
      const rows = await dbQuery<RowDataPacket[]>(
        `SELECT u.id AS user_id, u.full_name AS user_name, u.username, r.name AS role_name,
                COUNT(ft.id) AS transaction_count,
                COUNT(DISTINCT ft.applicant_id) AS applicant_count,
                COALESCE(SUM(CASE WHEN ft.payment_method = 'Online' THEN ft.fee_amount ELSE 0 END), 0) AS online_amount,
                COALESCE(SUM(CASE WHEN ft.payment_method = 'Bank' THEN ft.fee_amount ELSE 0 END), 0) AS bank_amount,
                COALESCE(SUM(ft.fee_amount), 0) AS total_amount
         FROM fee_transactions ft
         INNER JOIN users u ON u.id = ft.entered_by
         INNER JOIN roles r ON r.id = u.role_id
         WHERE ft.status = 'ACTIVE' AND DATE(ft.transaction_date) BETWEEN ? AND ?
         ${userId ? "AND u.id = ?" : ""}
         ${search ? "AND (u.full_name LIKE ? OR u.username LIKE ?)" : ""}
         GROUP BY u.id, u.full_name, u.username, r.name
         ORDER BY total_amount DESC`,
        [
          fromDate,
          toDate,
          ...(userId ? [userId] : []),
          ...(search ? [`%${search}%`, `%${search}%`] : []),
        ]
      );
      return { reportType, rows };
    }

    case "daily-summary": {
      const rows = await dbQuery<RowDataPacket[]>(
        `SELECT DATE_FORMAT(DATE(ft.transaction_date), '%Y-%m-%d') AS summary_date,
                COUNT(*) AS transaction_count,
                COUNT(DISTINCT ft.applicant_id) AS applicant_count,
                COALESCE(SUM(CASE WHEN ft.payment_method = 'Online' THEN ft.fee_amount ELSE 0 END), 0) AS online_amount,
                COALESCE(SUM(CASE WHEN ft.payment_method = 'Bank' THEN ft.fee_amount ELSE 0 END), 0) AS bank_amount,
                COALESCE(SUM(ft.fee_amount), 0) AS total_amount
         FROM fee_transactions ft
         WHERE ft.status = 'ACTIVE' AND DATE(ft.transaction_date) BETWEEN ? AND ?
         GROUP BY DATE(ft.transaction_date)
         ORDER BY summary_date DESC`,
        [fromDate, toDate]
      );
      return { reportType, rows };
    }

    case "monthly-summary": {
      const rows = await dbQuery<RowDataPacket[]>(
        `SELECT DATE_FORMAT(ft.transaction_date, '%Y-%m') AS month_key,
                DATE_FORMAT(ft.transaction_date, '%M %Y') AS month_label,
                COUNT(*) AS transaction_count,
                COUNT(DISTINCT ft.applicant_id) AS applicant_count,
                COALESCE(SUM(CASE WHEN ft.payment_method = 'Online' THEN ft.fee_amount ELSE 0 END), 0) AS online_amount,
                COALESCE(SUM(CASE WHEN ft.payment_method = 'Bank' THEN ft.fee_amount ELSE 0 END), 0) AS bank_amount,
                COALESCE(SUM(ft.fee_amount), 0) AS total_amount
         FROM fee_transactions ft
         WHERE ft.status = 'ACTIVE' AND DATE(ft.transaction_date) BETWEEN ? AND ?
         GROUP BY month_key, month_label
         ORDER BY month_key DESC`,
        [fromDate, toDate]
      );
      return { reportType, rows };
    }

    case "yearly-summary": {
      const rows = await dbQuery<RowDataPacket[]>(
        `SELECT YEAR(ft.transaction_date) AS year_num,
                COUNT(*) AS transaction_count,
                COUNT(DISTINCT ft.applicant_id) AS applicant_count,
                COALESCE(SUM(CASE WHEN ft.payment_method = 'Online' THEN ft.fee_amount ELSE 0 END), 0) AS online_amount,
                COALESCE(SUM(CASE WHEN ft.payment_method = 'Bank' THEN ft.fee_amount ELSE 0 END), 0) AS bank_amount,
                COALESCE(SUM(ft.fee_amount), 0) AS total_amount
         FROM fee_transactions ft
         WHERE ft.status = 'ACTIVE'
         GROUP BY YEAR(ft.transaction_date)
         ORDER BY year_num DESC`
      );
      return { reportType, rows };
    }

    case "applicant-history": {
      const q = search ? `%${search.trim()}%` : "%";
      const clean = search ? `%${search.trim().replace(/-/g, "")}%` : "%";
      const rows = await dbQuery<RowDataPacket[]>(
        `SELECT ft.id, ft.receipt_no, ft.transaction_date, a.full_name AS applicant_name, a.cnic,
                ft.category_name_snapshot, ft.challan_number, ft.fee_amount,
                ft.payment_method, ft.status, u.full_name AS entered_by_name
         FROM fee_transactions ft
         INNER JOIN applicants a ON a.id = ft.applicant_id
         INNER JOIN users u ON u.id = ft.entered_by
         WHERE (a.full_name LIKE ? OR a.cnic LIKE ? OR a.cnic_digits LIKE ?)
         ORDER BY ft.transaction_date DESC, ft.id DESC
         LIMIT 500`,
        [q, q, clean]
      );
      return { reportType, rows };
    }

    case "challan-search": {
      const q = search ? `%${search.trim()}%` : "%";
      const rows = await dbQuery<RowDataPacket[]>(
        `SELECT ft.id, ft.receipt_no, ft.challan_number, ft.transaction_date,
                a.full_name AS applicant_name, a.cnic,
                ft.category_name_snapshot, ft.fee_amount, ft.payment_method,
                ft.status, ft.cancellation_reason, u.full_name AS entered_by_name
         FROM fee_transactions ft
         INNER JOIN applicants a ON a.id = ft.applicant_id
         INNER JOIN users u ON u.id = ft.entered_by
         WHERE ft.challan_number LIKE ? OR ft.receipt_no LIKE ?
         ORDER BY ft.transaction_date DESC, ft.id DESC
         LIMIT 500`,
        [q, q]
      );
      return { reportType, rows };
    }

    case "date-wise": {
      const where: string[] = ["DATE(ft.transaction_date) BETWEEN ? AND ?"];
      const args: unknown[] = [fromDate, toDate];
      if (categoryId) {
        where.push("ft.licence_category_id = ?");
        args.push(categoryId);
      }
      if (search) {
        const q = `%${search.trim()}%`;
        where.push("(a.full_name LIKE ? OR a.cnic LIKE ? OR ft.challan_number LIKE ?)");
        args.push(q, q, q);
      }
      const rows = await dbQuery<RowDataPacket[]>(
        `SELECT ft.id, ft.receipt_no, ft.transaction_date, a.full_name AS applicant_name, a.cnic,
                ft.category_name_snapshot, ft.challan_number, ft.fee_amount, ft.payment_method,
                ft.status, u.full_name AS entered_by_name
         FROM fee_transactions ft
         INNER JOIN applicants a ON a.id = ft.applicant_id
         INNER JOIN users u ON u.id = ft.entered_by
         WHERE ${where.join(" AND ")}
         ORDER BY ft.transaction_date DESC, ft.id DESC
         LIMIT 1000`,
        args
      );
      return { reportType, rows };
    }

    case "cancelled": {
      const rows = await dbQuery<RowDataPacket[]>(
        `SELECT ft.id, ft.receipt_no, ft.transaction_date, a.full_name AS applicant_name, a.cnic,
                ft.category_name_snapshot, ft.challan_number, ft.fee_amount, ft.payment_method,
                eu.full_name AS entered_by_name,
                cu.full_name AS cancelled_by_name, ft.cancelled_at, ft.cancellation_reason
         FROM fee_transactions ft
         INNER JOIN applicants a ON a.id = ft.applicant_id
         INNER JOIN users eu ON eu.id = ft.entered_by
         LEFT JOIN users cu ON cu.id = ft.cancelled_by
         WHERE ft.status = 'VOID' AND DATE(ft.transaction_date) BETWEEN ? AND ?
         ${search ? "AND (a.full_name LIKE ? OR a.cnic LIKE ? OR ft.challan_number LIKE ? OR ft.cancellation_reason LIKE ?)" : ""}
         ORDER BY ft.cancelled_at DESC, ft.id DESC`,
        search
          ? [fromDate, toDate, `%${search}%`, `%${search}%`, `%${search}%`, `%${search}%`]
          : [fromDate, toDate]
      );
      return { reportType, rows };
    }

    case "category-count": {
      const rows = await dbQuery<RowDataPacket[]>(
        `SELECT ft.category_name_snapshot AS category_name,
                SUM(CASE WHEN ft.status = 'ACTIVE' THEN 1 ELSE 0 END) AS active_count,
                SUM(CASE WHEN ft.status = 'VOID' THEN 1 ELSE 0 END) AS void_count,
                COUNT(*) AS total_count,
                COALESCE(SUM(CASE WHEN ft.status = 'ACTIVE' THEN ft.fee_amount ELSE 0 END), 0) AS active_amount
         FROM fee_transactions ft
         WHERE DATE(ft.transaction_date) BETWEEN ? AND ?
         GROUP BY ft.category_name_snapshot
         ORDER BY active_count DESC`,
        [fromDate, toDate]
      );
      return { reportType, rows };
    }

    case "audit-trail": {
      const rows = await dbQuery<RowDataPacket[]>(
        `SELECT tal.id, tal.transaction_id, ft.receipt_no, ft.challan_number,
                a.full_name AS applicant_name, a.cnic,
                tal.action, tal.reason, tal.old_values, tal.new_values,
                tal.ip_address, tal.created_at,
                u.full_name AS performed_by_name, u.username AS performed_by_username
         FROM transaction_audit_logs tal
         INNER JOIN fee_transactions ft ON ft.id = tal.transaction_id
         INNER JOIN applicants a ON a.id = ft.applicant_id
         INNER JOIN users u ON u.id = tal.performed_by
         WHERE DATE(tal.created_at) BETWEEN ? AND ?
         ${search ? "AND (ft.challan_number LIKE ? OR ft.receipt_no LIKE ? OR a.cnic LIKE ? OR u.full_name LIKE ? OR tal.reason LIKE ?)" : ""}
         ORDER BY tal.created_at DESC, tal.id DESC
         LIMIT 500`,
        search
          ? [
              fromDate,
              toDate,
              `%${search}%`,
              `%${search}%`,
              `%${search}%`,
              `%${search}%`,
              `%${search}%`,
            ]
          : [fromDate, toDate]
      );
      return { reportType, rows };
    }

    default:
      return { reportType, rows: [] };
  }
}
