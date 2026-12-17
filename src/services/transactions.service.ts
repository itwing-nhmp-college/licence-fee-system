import type { RowDataPacket } from "mysql2/promise";
import { dbQuery, withTransaction } from "@/lib/db/pool";
import { AppError } from "@/lib/errors";
import type { AuthenticatedUser, PaymentMethod } from "@/lib/types";
import { normalizeCnic } from "@/lib/validation";

export interface TransactionFilterParams {
  cnic?: string;
  challan?: string;
  categoryId?: number | null;
  paymentMethod?: string;
  status?: string;
  enteredBy?: number | null;
  fromDate?: string;
  toDate?: string;
  search?: string;
  sortBy?: string;
  sortDir?: "asc" | "desc";
  page?: number;
  pageSize?: number;
}

const SORT_COLUMN_MAP: Record<string, string> = {
  id: "ft.id",
  transaction_date: "ft.transaction_date",
  applicant_name: "a.full_name",
  cnic: "a.cnic",
  category_name_snapshot: "ft.category_name_snapshot",
  fee_amount: "ft.fee_amount",
  challan_number: "ft.challan_number",
  payment_method: "ft.payment_method",
  status: "ft.status",
};

export async function listTransactions(params: TransactionFilterParams) {
  const page = Math.max(1, params.page || 1);
  const pageSize = Math.min(200, Math.max(1, params.pageSize || 25));
  const offset = (page - 1) * pageSize;

  const where: string[] = ["1=1"];
  const args: unknown[] = [];

  if (params.cnic && params.cnic.trim()) {
    const clean = params.cnic.trim().replace(/-/g, "");
    where.push("(a.cnic LIKE ? OR a.cnic_digits LIKE ?)");
    args.push(`%${params.cnic.trim()}%`, `%${clean}%`);
  }

  if (params.challan && params.challan.trim()) {
    where.push("ft.challan_number LIKE ?");
    args.push(`%${params.challan.trim()}%`);
  }

  if (params.categoryId) {
    where.push("ft.licence_category_id = ?");
    args.push(params.categoryId);
  }

  if (params.paymentMethod === "Online" || params.paymentMethod === "Bank") {
    where.push("ft.payment_method = ?");
    args.push(params.paymentMethod);
  }

  if (params.status === "ACTIVE" || params.status === "VOID") {
    where.push("ft.status = ?");
    args.push(params.status);
  }

  if (params.enteredBy) {
    where.push("ft.entered_by = ?");
    args.push(params.enteredBy);
  }

  if (params.fromDate && params.fromDate.trim()) {
    where.push("DATE(ft.transaction_date) >= ?");
    args.push(params.fromDate.trim());
  }

  if (params.toDate && params.toDate.trim()) {
    where.push("DATE(ft.transaction_date) <= ?");
    args.push(params.toDate.trim());
  }

  if (params.search && params.search.trim()) {
    const q = `%${params.search.trim()}%`;
    where.push(
      "(a.full_name LIKE ? OR a.cnic LIKE ? OR ft.challan_number LIKE ? OR ft.receipt_no LIKE ? OR ft.category_name_snapshot LIKE ?)"
    );
    args.push(q, q, q, q, q);
  }

  const whereSql = where.join(" AND ");
  const sortCol = SORT_COLUMN_MAP[params.sortBy || "transaction_date"] || "ft.transaction_date";
  const sortDir = params.sortDir === "asc" ? "ASC" : "DESC";

  const countRows = await dbQuery<RowDataPacket[]>(
    `SELECT COUNT(*) AS total,
            COALESCE(SUM(CASE WHEN ft.status = 'ACTIVE' THEN ft.fee_amount ELSE 0 END), 0) AS active_sum,
            COALESCE(SUM(CASE WHEN ft.status = 'ACTIVE' AND ft.payment_method = 'Online' THEN ft.fee_amount ELSE 0 END), 0) AS online_sum,
            COALESCE(SUM(CASE WHEN ft.status = 'ACTIVE' AND ft.payment_method = 'Bank' THEN ft.fee_amount ELSE 0 END), 0) AS bank_sum,
            SUM(CASE WHEN ft.status = 'VOID' THEN 1 ELSE 0 END) AS void_count
     FROM fee_transactions ft
     INNER JOIN applicants a ON a.id = ft.applicant_id
     WHERE ${whereSql}`,
    args
  );

  const total = Number(countRows[0]?.total || 0);

  const rows = await dbQuery<RowDataPacket[]>(
    `SELECT ft.id, ft.receipt_no, ft.applicant_id, a.full_name AS applicant_name, a.cnic,
            ft.licence_category_id, ft.category_name_snapshot, ft.fee_amount,
            ft.challan_number, ft.payment_method, ft.transaction_date,
            ft.entered_by, eu.full_name AS entered_by_name, eu.username AS entered_by_username,
            ft.status, ft.cancelled_by, cu.full_name AS cancelled_by_name,
            ft.cancelled_at, ft.cancellation_reason, ft.created_at, ft.updated_at
     FROM fee_transactions ft
     INNER JOIN applicants a ON a.id = ft.applicant_id
     INNER JOIN users eu ON eu.id = ft.entered_by
     LEFT JOIN users cu ON cu.id = ft.cancelled_by
     WHERE ${whereSql}
     ORDER BY ${sortCol} ${sortDir}, ft.id ${sortDir}
     LIMIT ? OFFSET ?`,
    [...args, pageSize, offset]
  );

  return {
    items: rows,
    totals: {
      totalRecords: total,
      activeAmount: Number(countRows[0]?.active_sum || 0),
      onlineAmount: Number(countRows[0]?.online_sum || 0),
      bankAmount: Number(countRows[0]?.bank_sum || 0),
      voidCount: Number(countRows[0]?.void_count || 0),
    },
    pagination: {
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    },
  };
}

export async function getTransactionDetails(transactionId: number) {
  const rows = await dbQuery<RowDataPacket[]>(
    `SELECT ft.*, a.full_name AS applicant_name, a.cnic,
            eu.full_name AS entered_by_name, eu.username AS entered_by_username,
            cu.full_name AS cancelled_by_name, uu.full_name AS updated_by_name
     FROM fee_transactions ft
     INNER JOIN applicants a ON a.id = ft.applicant_id
     INNER JOIN users eu ON eu.id = ft.entered_by
     LEFT JOIN users cu ON cu.id = ft.cancelled_by
     LEFT JOIN users uu ON uu.id = ft.updated_by
     WHERE ft.id = ?
     LIMIT 1`,
    [transactionId]
  );

  const tx = rows[0];
  if (!tx) {
    throw new AppError("Transaction not found.", 404, "TRANSACTION_NOT_FOUND");
  }

  const auditLogs = await dbQuery<RowDataPacket[]>(
    `SELECT tal.id, tal.action, tal.reason, tal.old_values, tal.new_values, tal.ip_address, tal.created_at,
            u.full_name AS performed_by_name, u.username AS performed_by_username
     FROM transaction_audit_logs tal
     INNER JOIN users u ON u.id = tal.performed_by
     WHERE tal.transaction_id = ?
     ORDER BY tal.created_at DESC, tal.id DESC`,
    [transactionId]
  );

  const applicantHistory = await dbQuery<RowDataPacket[]>(
    `SELECT ft.id, ft.receipt_no, ft.category_name_snapshot, ft.fee_amount, ft.challan_number,
            ft.payment_method, ft.transaction_date, ft.status, u.full_name AS entered_by_name
     FROM fee_transactions ft
     INNER JOIN users u ON u.id = ft.entered_by
     WHERE ft.applicant_id = ?
     ORDER BY ft.transaction_date DESC, ft.id DESC
     LIMIT 30`,
    [tx.applicant_id]
  );

  return {
    transaction: tx,
    auditLogs,
    applicantHistory,
  };
}

export async function updateTransaction(
  transactionId: number,
  input: {
    licenceCategoryId: number;
    challanNumber: string;
    paymentMethod: PaymentMethod;
    transactionDate?: string;
    reason: string;
  },
  actor: AuthenticatedUser,
  ipAddress?: string
) {
  return withTransaction(async (conn) => {
    const [txRows] = await conn.query<RowDataPacket[]>(
      "SELECT * FROM fee_transactions WHERE id = ? LIMIT 1 FOR UPDATE",
      [transactionId]
    );
    const current = txRows[0];
    if (!current) {
      throw new AppError("Transaction not found.", 404, "TRANSACTION_NOT_FOUND");
    }
    if (current.status !== "ACTIVE") {
      throw new AppError(
        "Voided transactions cannot be edited.",
        400,
        "CANNOT_EDIT_VOID_TRANSACTION"
      );
    }

    const [catRows] = await conn.query<RowDataPacket[]>(
      "SELECT id, category_name, fee_amount, status, is_deleted FROM licence_categories WHERE id = ? LIMIT 1",
      [input.licenceCategoryId]
    );
    const cat = catRows[0];
    if (!cat || Number(cat.is_deleted) === 1 || cat.status !== "ACTIVE") {
      throw new AppError("Selected licence category must be active.", 400, "CATEGORY_INVALID");
    }

    const trimmedChallan = input.challanNumber.trim();

    let nextCategoryName = String(current.category_name_snapshot);
    let nextFeeAmount = Number(current.fee_amount);
    if (Number(current.licence_category_id) !== input.licenceCategoryId) {
      nextCategoryName = String(cat.category_name);
      nextFeeAmount = Number(cat.fee_amount);
    }

    let nextTxDate = String(current.transaction_date);
    if (input.transactionDate && input.transactionDate.trim()) {
      const dt = new Date(input.transactionDate);
      if (Number.isNaN(dt.getTime())) {
        throw new AppError("Invalid transaction date.", 400);
      }
      nextTxDate = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(
        dt.getDate()
      ).padStart(2, "0")} ${String(dt.getHours()).padStart(2, "0")}:${String(
        dt.getMinutes()
      ).padStart(2, "0")}:${String(dt.getSeconds()).padStart(2, "0")}`;
    }

    const oldValues = {
      licenceCategoryId: Number(current.licence_category_id),
      categoryNameSnapshot: String(current.category_name_snapshot),
      feeAmount: Number(current.fee_amount),
      challanNumber: String(current.challan_number),
      paymentMethod: String(current.payment_method),
      transactionDate: String(current.transaction_date),
    };

    const newValues = {
      licenceCategoryId: input.licenceCategoryId,
      categoryNameSnapshot: nextCategoryName,
      feeAmount: nextFeeAmount,
      challanNumber: trimmedChallan,
      paymentMethod: input.paymentMethod,
      transactionDate: nextTxDate,
    };

    await conn.execute(
      `UPDATE fee_transactions
       SET licence_category_id = ?, category_name_snapshot = ?, fee_amount = ?,
           challan_number = ?, payment_method = ?, transaction_date = ?, updated_by = ?
       WHERE id = ?`,
      [
        input.licenceCategoryId,
        nextCategoryName,
        nextFeeAmount.toFixed(2),
        trimmedChallan,
        input.paymentMethod,
        nextTxDate,
        actor.id,
        transactionId,
      ]
    );

    await conn.execute(
      `INSERT INTO transaction_audit_logs
        (transaction_id, action, performed_by, reason, old_values, new_values, ip_address)
       VALUES (?, 'UPDATE', ?, ?, ?, ?, ?)`,
      [
        transactionId,
        actor.id,
        input.reason,
        JSON.stringify(oldValues),
        JSON.stringify(newValues),
        ipAddress ?? null,
      ]
    );

    await conn.execute(
      `INSERT INTO user_activity_logs (user_id, actor_type, action, entity_type, entity_id, description, ip_address)
       VALUES (?, 'USER', 'UPDATE_TRANSACTION', 'fee_transaction', ?, ?, ?)`,
      [
        actor.id,
        String(transactionId),
        `Edited transaction #${transactionId} (${current.receipt_no}): ${input.reason}`,
        ipAddress ?? null,
      ]
    );
  });
}

export async function voidTransaction(
  transactionId: number,
  reason: string,
  actor: AuthenticatedUser,
  ipAddress?: string
) {
  return withTransaction(async (conn) => {
    const [txRows] = await conn.query<RowDataPacket[]>(
      "SELECT * FROM fee_transactions WHERE id = ? LIMIT 1 FOR UPDATE",
      [transactionId]
    );
    const current = txRows[0];
    if (!current) {
      throw new AppError("Transaction not found.", 404, "TRANSACTION_NOT_FOUND");
    }
    if (current.status === "VOID") {
      throw new AppError("Transaction is already voided.", 400, "ALREADY_VOID");
    }

    await conn.execute(
      `UPDATE fee_transactions
       SET status = 'VOID', cancelled_by = ?, cancelled_at = NOW(), cancellation_reason = ?, updated_by = ?
       WHERE id = ?`,
      [actor.id, reason, actor.id, transactionId]
    );

    await conn.execute(
      `INSERT INTO transaction_audit_logs
        (transaction_id, action, performed_by, reason, old_values, new_values, ip_address)
       VALUES (?, 'VOID', ?, ?, ?, ?, ?)`,
      [
        transactionId,
        actor.id,
        reason,
        JSON.stringify({ status: "ACTIVE", feeAmount: Number(current.fee_amount) }),
        JSON.stringify({ status: "VOID", cancellationReason: reason }),
        ipAddress ?? null,
      ]
    );

    await conn.execute(
      `INSERT INTO user_activity_logs (user_id, actor_type, action, entity_type, entity_id, description, ip_address)
       VALUES (?, 'USER', 'VOID_TRANSACTION', 'fee_transaction', ?, ?, ?)`,
      [
        actor.id,
        String(transactionId),
        `Voided transaction #${transactionId} (${current.receipt_no}, Challan ${current.challan_number}): ${reason}`,
        ipAddress ?? null,
      ]
    );
  });
}

export async function searchApplicantHistoryByCnic(rawCnic: string) {
  const normalized = normalizeCnic(rawCnic);
  if (!normalized) {
    throw new AppError("Invalid CNIC format.", 400);
  }
  const rows = await dbQuery<RowDataPacket[]>(
    "SELECT * FROM applicants WHERE cnic_digits = ? LIMIT 1",
    [normalized.digits]
  );
  return rows[0] || null;
}
