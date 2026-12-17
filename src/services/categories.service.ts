import type { RowDataPacket } from "mysql2/promise";
import { logUserActivity } from "@/lib/auth";
import { dbExecute, dbQuery, withTransaction } from "@/lib/db/pool";
import { AppError } from "@/lib/errors";
import type { CategoryStatus } from "@/lib/types";

export async function listCategories(params: {
  search?: string;
  status?: string;
  activeOnly?: boolean;
}) {
  const where: string[] = ["lc.is_deleted = 0"];
  const args: unknown[] = [];

  if (params.activeOnly) {
    where.push("lc.status = 'ACTIVE'");
  } else if (params.status === "ACTIVE" || params.status === "INACTIVE") {
    where.push("lc.status = ?");
    args.push(params.status);
  }

  if (params.search && params.search.trim()) {
    const q = `%${params.search.trim()}%`;
    where.push("(lc.category_name LIKE ? OR lc.description LIKE ?)");
    args.push(q, q);
  }

  const rows = await dbQuery<RowDataPacket[]>(
    `SELECT lc.id, lc.category_name, lc.fee_amount, lc.description, lc.status,
            lc.created_by, cb.full_name AS created_by_name,
            lc.updated_by, ub.full_name AS updated_by_name,
            lc.created_at, lc.updated_at,
            (SELECT COUNT(*) FROM fee_transactions ft WHERE ft.licence_category_id = lc.id AND ft.status = 'ACTIVE') AS active_tx_count,
            (SELECT COALESCE(SUM(ft.fee_amount), 0) FROM fee_transactions ft WHERE ft.licence_category_id = lc.id AND ft.status = 'ACTIVE') AS total_collected
     FROM licence_categories lc
     LEFT JOIN users cb ON cb.id = lc.created_by
     LEFT JOIN users ub ON ub.id = lc.updated_by
     WHERE ${where.join(" AND ")}
     ORDER BY lc.category_name ASC`,
    args
  );

  return rows;
}

export async function createCategory(
  input: {
    categoryName: string;
    feeAmount: number;
    description?: string | null;
    status: CategoryStatus;
  },
  actorId: number,
  ipAddress?: string
) {
  const dup = await dbQuery<RowDataPacket[]>(
    "SELECT id FROM licence_categories WHERE category_name = ? AND is_deleted = 0 LIMIT 1",
    [input.categoryName]
  );
  if (dup[0]) {
    throw new AppError("A licence category with this name already exists.", 409, "CATEGORY_EXISTS");
  }

  const res = await dbExecute(
    `INSERT INTO licence_categories (category_name, fee_amount, description, status, created_by, updated_by)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      input.categoryName,
      Number(input.feeAmount).toFixed(2),
      input.description || null,
      input.status,
      actorId,
      actorId,
    ]
  );

  await logUserActivity({
    userId: actorId,
    action: "CREATE_CATEGORY",
    entityType: "licence_category",
    entityId: res.insertId,
    description: `Created licence category '${input.categoryName}' (Fee: Rs. ${Number(input.feeAmount).toFixed(2)}).`,
    ipAddress,
  });

  return res.insertId;
}

export async function updateCategory(
  categoryId: number,
  input: {
    categoryName: string;
    feeAmount: number;
    description?: string | null;
    status: CategoryStatus;
  },
  actorId: number,
  ipAddress?: string
) {
  const rows = await dbQuery<RowDataPacket[]>(
    "SELECT id, category_name, fee_amount FROM licence_categories WHERE id = ? AND is_deleted = 0 LIMIT 1",
    [categoryId]
  );
  if (!rows[0]) {
    throw new AppError("Licence category not found.", 404, "CATEGORY_NOT_FOUND");
  }

  const dup = await dbQuery<RowDataPacket[]>(
    "SELECT id FROM licence_categories WHERE category_name = ? AND is_deleted = 0 AND id <> ? LIMIT 1",
    [input.categoryName, categoryId]
  );
  if (dup[0]) {
    throw new AppError("Another category already uses this name.", 409, "CATEGORY_EXISTS");
  }

  await dbExecute(
    `UPDATE licence_categories
     SET category_name = ?, fee_amount = ?, description = ?, status = ?, updated_by = ?
     WHERE id = ?`,
    [
      input.categoryName,
      Number(input.feeAmount).toFixed(2),
      input.description || null,
      input.status,
      actorId,
      categoryId,
    ]
  );

  await logUserActivity({
    userId: actorId,
    action: "UPDATE_CATEGORY",
    entityType: "licence_category",
    entityId: categoryId,
    description: `Updated category '${input.categoryName}' (Fee: Rs. ${Number(input.feeAmount).toFixed(2)}, Status: ${input.status}). Existing transactions retain their original snapshot fees.`,
    ipAddress,
  });
}

export async function setCategoryStatus(
  categoryId: number,
  status: CategoryStatus,
  actorId: number,
  ipAddress?: string
) {
  const rows = await dbQuery<RowDataPacket[]>(
    "SELECT id, category_name FROM licence_categories WHERE id = ? AND is_deleted = 0 LIMIT 1",
    [categoryId]
  );
  if (!rows[0]) {
    throw new AppError("Licence category not found.", 404, "CATEGORY_NOT_FOUND");
  }

  await dbExecute(
    "UPDATE licence_categories SET status = ?, updated_by = ? WHERE id = ?",
    [status, actorId, categoryId]
  );

  await logUserActivity({
    userId: actorId,
    action: status === "ACTIVE" ? "ACTIVATE_CATEGORY" : "DEACTIVATE_CATEGORY",
    entityType: "licence_category",
    entityId: categoryId,
    description: `${status === "ACTIVE" ? "Activated" : "Deactivated"} category '${rows[0].category_name}'.`,
    ipAddress,
  });
}

export async function deleteCategory(categoryId: number, actorId: number, ipAddress?: string) {
  return withTransaction(async (conn) => {
    const [rows] = await conn.query<RowDataPacket[]>(
      "SELECT id, category_name FROM licence_categories WHERE id = ? AND is_deleted = 0 LIMIT 1",
      [categoryId]
    );
    if (!rows[0]) {
      throw new AppError("Licence category not found.", 404, "CATEGORY_NOT_FOUND");
    }

    const [txRows] = await conn.query<RowDataPacket[]>(
      "SELECT COUNT(*) AS cnt FROM fee_transactions WHERE licence_category_id = ?",
      [categoryId]
    );
    const hasTransactions = Number(txRows[0]?.cnt || 0) > 0;

    if (hasTransactions) {
      await conn.execute(
        `UPDATE licence_categories
         SET is_deleted = 1, deleted_marker = id, status = 'INACTIVE', deleted_at = NOW(), updated_by = ?
         WHERE id = ?`,
        [actorId, categoryId]
      );
    } else {
      await conn.execute("DELETE FROM licence_categories WHERE id = ?", [categoryId]);
    }

    await conn.execute(
      `INSERT INTO user_activity_logs (user_id, actor_type, action, entity_type, entity_id, description, ip_address)
       VALUES (?, 'USER', 'DELETE_CATEGORY', 'licence_category', ?, ?, ?)`,
      [
        actorId,
        String(categoryId),
        `${hasTransactions ? "Soft-deleted" : "Deleted"} licence category '${rows[0].category_name}'.`,
        ipAddress ?? null,
      ]
    );

    return {
      softDeleted: hasTransactions,
      permanentlyDeleted: !hasTransactions,
    };
  });
}
