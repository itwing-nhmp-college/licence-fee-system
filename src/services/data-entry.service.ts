import crypto from "node:crypto";
import type { ResultSetHeader, RowDataPacket } from "mysql2/promise";
import { dbQuery, withTransaction } from "@/lib/db/pool";
import { AppError } from "@/lib/errors";
import type { AuthenticatedUser, PaymentMethod } from "@/lib/types";
import { normalizeCnic } from "@/lib/validation";

export async function lookupApplicantByCnic(rawCnic: string) {
  const normalized = normalizeCnic(rawCnic);
  if (!normalized) {
    throw new AppError(
      "Invalid Pakistani CNIC format. Expected 12345-1234567-1 or 13 digits.",
      400,
      "INVALID_CNIC"
    );
  }

  const applicantRows = await dbQuery<RowDataPacket[]>(
    `SELECT id, cnic, full_name, created_at, updated_at
     FROM applicants
     WHERE cnic_digits = ?
     LIMIT 1`,
    [normalized.digits]
  );

  if (!applicantRows[0]) {
    return {
      found: false,
      cnic: normalized.formatted,
      applicant: null,
      transactions: [],
      summary: { totalTransactions: 0, activeTransactions: 0, activeTotalAmount: 0 },
    };
  }

  const applicant = applicantRows[0];
  const transactions = await dbQuery<RowDataPacket[]>(
    `SELECT ft.id, ft.receipt_no, ft.licence_category_id, ft.category_name_snapshot,
            ft.fee_amount, ft.challan_number, ft.payment_method, ft.transaction_date,
            ft.status, ft.cancellation_reason, ft.created_at,
            u.full_name AS entered_by_name
     FROM fee_transactions ft
     INNER JOIN users u ON u.id = ft.entered_by
     WHERE ft.applicant_id = ?
     ORDER BY ft.transaction_date DESC, ft.id DESC`,
    [applicant.id]
  );

  const activeTxs = transactions.filter((t) => t.status === "ACTIVE");
  const activeTotalAmount = activeTxs.reduce((sum, t) => sum + Number(t.fee_amount), 0);

  return {
    found: true,
    cnic: normalized.formatted,
    applicant,
    transactions,
    summary: {
      totalTransactions: transactions.length,
      activeTransactions: activeTxs.length,
      activeTotalAmount,
    },
  };
}

function generateReceiptNo(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  const rand = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `RCP-${y}${m}${d}-${rand}`;
}

export async function submitFeeEntries(
  input: {
    cnic: string;
    applicantName: string;
    allowDuplicateCategories?: boolean;
    transactionDate?: string;
    submissionId?: string;
    rows: {
      licenceCategoryId: number;
      challanNumber: string;
      paymentMethod: PaymentMethod;
    }[];
  },
  actor: AuthenticatedUser,
  ipAddress?: string
) {
  const normalized = normalizeCnic(input.cnic);
  if (!normalized) {
    throw new AppError("Invalid Pakistani CNIC format.", 400, "INVALID_CNIC");
  }

  // Check duplicate licence category rule
  const seenCategoryIds = new Set<number>();
  let hasDuplicateCategory = false;
  for (const row of input.rows) {
    if (seenCategoryIds.has(row.licenceCategoryId)) {
      hasDuplicateCategory = true;
      break;
    }
    seenCategoryIds.add(row.licenceCategoryId);
  }

  if (hasDuplicateCategory) {
    const canBypass =
      Boolean(input.allowDuplicateCategories) &&
      actor.permissions.includes("data_entry:allow_duplicate_category");

    if (!canBypass) {
      throw new AppError(
        "Duplicate licence categories in a single submission are not permitted unless explicitly authorized by an administrator.",
        400,
        "DUPLICATE_CATEGORY_NOT_ALLOWED"
      );
    }
  }

  // Duplicate challan numbers are allowed (e.g., multiple categories or shared slips)

  // Validate optional transaction date or use current server timestamp
  let txDateSql: string | null = null;
  if (input.transactionDate && input.transactionDate.trim()) {
    const dt = new Date(input.transactionDate);
    if (Number.isNaN(dt.getTime())) {
      throw new AppError("Invalid transaction date.", 400, "INVALID_DATE");
    }
    txDateSql = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(
      dt.getDate()
    ).padStart(2, "0")} ${String(dt.getHours()).padStart(2, "0")}:${String(
      dt.getMinutes()
    ).padStart(2, "0")}:${String(dt.getSeconds()).padStart(2, "0")}`;
  }

  return withTransaction(async (conn) => {
    // 1. Idempotency guard against accidental duplicate submission
    if (input.submissionId) {
      const [existingSub] = await conn.query<RowDataPacket[]>(
        "SELECT id, receipt_no FROM fee_transactions WHERE submission_id = ? LIMIT 1",
        [input.submissionId]
      );
      if (existingSub[0]) {
        throw new AppError(
          `This submission was already recorded (Receipt ${existingSub[0].receipt_no}).`,
          409,
          "DUPLICATE_SUBMISSION"
        );
      }
    }

    // 2. Verify all selected licence categories are ACTIVE and non-deleted
    const uniqueCategoryIds = Array.from(seenCategoryIds);
    const placeholders = uniqueCategoryIds.map(() => "?").join(",");
    const [catRows] = await conn.query<RowDataPacket[]>(
      `SELECT id, category_name, fee_amount, status, is_deleted
       FROM licence_categories
       WHERE id IN (${placeholders})`,
      uniqueCategoryIds
    );

    const catMap = new Map<
      number,
      { id: number; categoryName: string; feeAmount: number; status: string; isDeleted: number }
    >();
    for (const c of catRows) {
      catMap.set(Number(c.id), {
        id: Number(c.id),
        categoryName: String(c.category_name),
        feeAmount: Number(c.fee_amount),
        status: String(c.status),
        isDeleted: Number(c.is_deleted),
      });
    }

    for (const row of input.rows) {
      const cat = catMap.get(row.licenceCategoryId);
      if (!cat || cat.isDeleted === 1) {
        throw new AppError(
          `Selected licence category ID ${row.licenceCategoryId} does not exist.`,
          400,
          "CATEGORY_NOT_FOUND"
        );
      }
      if (cat.status !== "ACTIVE") {
        throw new AppError(
          `Licence category '${cat.categoryName}' is currently inactive and cannot be used for new entries.`,
          400,
          "CATEGORY_INACTIVE"
        );
      }
    }

    // 3. Find or create applicant by CNIC digits
    const [appRows] = await conn.query<RowDataPacket[]>(
      "SELECT id, full_name FROM applicants WHERE cnic_digits = ? LIMIT 1 FOR UPDATE",
      [normalized.digits]
    );

    let applicantId: number;
    if (appRows[0]) {
      applicantId = Number(appRows[0].id);
      if (String(appRows[0].full_name).trim() !== input.applicantName.trim()) {
        await conn.execute(
          "UPDATE applicants SET full_name = ?, updated_by = ? WHERE id = ?",
          [input.applicantName.trim(), actor.id, applicantId]
        );
      }
    } else {
      const [appInsert] = await conn.execute<ResultSetHeader>(
        `INSERT INTO applicants (cnic, cnic_digits, full_name, created_by, updated_by)
         VALUES (?, ?, ?, ?, ?)`,
        [normalized.formatted, normalized.digits, input.applicantName.trim(), actor.id, actor.id]
      );
      applicantId = appInsert.insertId;
    }

    // 5. Insert separate transaction record per licence category with snapshot values
    const receiptNo = generateReceiptNo();
    const savedTransactions: {
      id: number;
      receiptNo: string;
      licenceCategoryId: number;
      categoryNameSnapshot: string;
      feeAmount: number;
      challanNumber: string;
      paymentMethod: PaymentMethod;
    }[] = [];

    let grandTotal = 0;

    for (const row of input.rows) {
      const cat = catMap.get(row.licenceCategoryId)!;
      const feeAmount = Number(cat.feeAmount.toFixed(2));
      grandTotal += feeAmount;

      const [txInsert] = await conn.execute<ResultSetHeader>(
        `INSERT INTO fee_transactions
          (receipt_no, submission_id, applicant_id, licence_category_id, category_name_snapshot,
           fee_amount, challan_number, payment_method, transaction_date, entered_by, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ${txDateSql ? "?" : "NOW()"}, ?, 'ACTIVE')`,
        txDateSql
          ? [
              receiptNo,
              input.submissionId || null,
              applicantId,
              cat.id,
              cat.categoryName,
              feeAmount.toFixed(2),
              row.challanNumber.trim(),
              row.paymentMethod,
              txDateSql,
              actor.id,
            ]
          : [
              receiptNo,
              input.submissionId || null,
              applicantId,
              cat.id,
              cat.categoryName,
              feeAmount.toFixed(2),
              row.challanNumber.trim(),
              row.paymentMethod,
              actor.id,
            ]
      );

      const txId = txInsert.insertId;
      savedTransactions.push({
        id: txId,
        receiptNo,
        licenceCategoryId: cat.id,
        categoryNameSnapshot: cat.categoryName,
        feeAmount,
        challanNumber: row.challanNumber.trim(),
        paymentMethod: row.paymentMethod,
      });

      await conn.execute(
        `INSERT INTO transaction_audit_logs
          (transaction_id, action, performed_by, reason, new_values, ip_address)
         VALUES (?, 'CREATE', ?, 'Initial fee entry submission', ?, ?)`,
        [
          txId,
          actor.id,
          JSON.stringify({
            receiptNo,
            applicantId,
            cnic: normalized.formatted,
            applicantName: input.applicantName.trim(),
            licenceCategoryId: cat.id,
            categoryNameSnapshot: cat.categoryName,
            feeAmount,
            challanNumber: row.challanNumber.trim(),
            paymentMethod: row.paymentMethod,
          }),
          ipAddress ?? null,
        ]
      );
    }

    await conn.execute(
      `INSERT INTO user_activity_logs (user_id, actor_type, action, entity_type, entity_id, description, metadata, ip_address)
       VALUES (?, 'USER', 'FEE_ENTRY_SUBMITTED', 'receipt', ?, ?, ?, ?)`,
      [
        actor.id,
        receiptNo,
        `Submitted ${savedTransactions.length} fee transaction(s) for ${input.applicantName.trim()} (${normalized.formatted}), Total Rs. ${grandTotal.toFixed(2)}.`,
        JSON.stringify({ receiptNo, applicantId, count: savedTransactions.length, grandTotal }),
        ipAddress ?? null,
      ]
    );

    const [txDateRow] = await conn.query<RowDataPacket[]>(
      "SELECT transaction_date FROM fee_transactions WHERE id = ? LIMIT 1",
      [savedTransactions[0].id]
    );

    return {
      receiptNo,
      transactionDate: String(txDateRow[0]?.transaction_date || new Date().toISOString()),
      applicant: {
        id: applicantId,
        cnic: normalized.formatted,
        fullName: input.applicantName.trim(),
      },
      enteredBy: {
        id: actor.id,
        fullName: actor.fullName,
        username: actor.username,
      },
      transactions: savedTransactions,
      grandTotal: Number(grandTotal.toFixed(2)),
    };
  });
}
