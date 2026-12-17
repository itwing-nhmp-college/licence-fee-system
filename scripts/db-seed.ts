import crypto from "node:crypto";
import type { ResultSetHeader, RowDataPacket } from "mysql2/promise";
import { hashPassword } from "../src/lib/auth";
import { initializeDatabase } from "../src/lib/db/migrations";
import { dbQuery, resetPool, withTransaction } from "../src/lib/db/pool";

async function main() {
  if (process.env.NODE_ENV === "production" && !process.argv.includes("--allow-prod")) {
    throw new Error("Refusing to seed sample development data in production without --allow-prod.");
  }

  console.log("Initializing schema...");
  await initializeDatabase();

  const devPassword =
    process.env.SEED_USER_PASSWORD?.trim() || `Dev#${crypto.randomBytes(4).toString("hex")}9`;
  const passwordHash = await hashPassword(devPassword);

  const roles = await dbQuery<RowDataPacket[]>("SELECT id, name FROM roles");
  const roleMap = new Map<string, number>();
  for (const r of roles) roleMap.set(String(r.name), Number(r.id));

  await withTransaction(async (conn) => {
    const sampleUsers = [
      {
        fullName: "System Super Admin",
        username: "superadmin",
        email: "superadmin@licence.local",
        phone: "0300-1111111",
        role: "Super Admin",
      },
      {
        fullName: "Tariq Mahmood (Admin)",
        username: "admin.tariq",
        email: "tariq@licence.local",
        phone: "0300-2222222",
        role: "Admin",
      },
      {
        fullName: "Ahmed Raza (Operator)",
        username: "op.ahmed",
        email: "ahmed@licence.local",
        phone: "0300-3333333",
        role: "Data Entry Operator",
      },
      {
        fullName: "Sara Khan (Viewer)",
        username: "viewer.sara",
        email: "sara@licence.local",
        phone: "0300-4444444",
        role: "Report Viewer",
      },
    ];

    const userIds: Record<string, number> = {};
    for (const u of sampleUsers) {
      const [existing] = await conn.query<RowDataPacket[]>(
        "SELECT id FROM users WHERE username = ? AND is_deleted = 0 LIMIT 1",
        [u.username]
      );
      if (existing[0]) {
        userIds[u.username] = Number(existing[0].id);
      } else {
        const [ins] = await conn.execute<ResultSetHeader>(
          `INSERT INTO users (full_name, username, password_hash, email, phone_number, role_id, status)
           VALUES (?, ?, ?, ?, ?, ?, 'ACTIVE')`,
          [u.fullName, u.username, passwordHash, u.email, u.phone, roleMap.get(u.role)!]
        );
        userIds[u.username] = ins.insertId;
      }
    }

    const categories = [
      { name: "Learner Licence", fee: 500, desc: "Initial learner driving permit fee" },
      { name: "Renewal Licence", fee: 1000, desc: "Standard driving licence renewal fee" },
      { name: "Duplicate Licence", fee: 750, desc: "Replacement fee for lost or damaged licence" },
      { name: "Permanent LTV/HTV Licence", fee: 1500, desc: "Commercial & passenger vehicle endorsement" },
      { name: "International Driving Permit", fee: 2500, desc: "1-year international driving permit" },
    ];

    const catMap = new Map<string, { id: number; fee: number }>();
    for (const c of categories) {
      const [existing] = await conn.query<RowDataPacket[]>(
        "SELECT id, fee_amount FROM licence_categories WHERE category_name = ? AND is_deleted = 0 LIMIT 1",
        [c.name]
      );
      if (existing[0]) {
        catMap.set(c.name, { id: Number(existing[0].id), fee: Number(existing[0].fee_amount) });
      } else {
        const [ins] = await conn.execute<ResultSetHeader>(
          `INSERT INTO licence_categories (category_name, fee_amount, description, status, created_by)
           VALUES (?, ?, ?, 'ACTIVE', ?)`,
          [c.name, c.fee.toFixed(2), c.desc, userIds["superadmin"]]
        );
        catMap.set(c.name, { id: ins.insertId, fee: c.fee });
      }
    }

    const [txCountRows] = await conn.query<RowDataPacket[]>(
      "SELECT COUNT(*) AS cnt FROM fee_transactions"
    );
    if (Number(txCountRows[0]?.cnt || 0) === 0) {
      const sampleApplicants = [
        { cnic: "35202-1234567-1", digits: "3520212345671", name: "Muhammad Ali" },
        { cnic: "35202-2345678-3", digits: "3520223456783", name: "Usman Khan" },
        { cnic: "61101-3456789-5", digits: "6110134567895", name: "Bilal Ahmed" },
        { cnic: "42101-4567890-7", digits: "4210145678907", name: "Ayesha Siddiqui" },
      ];

      const appIds: number[] = [];
      for (const a of sampleApplicants) {
        const [ex] = await conn.query<RowDataPacket[]>(
          "SELECT id FROM applicants WHERE cnic_digits = ? LIMIT 1",
          [a.digits]
        );
        if (ex[0]) {
          appIds.push(Number(ex[0].id));
        } else {
          const [ins] = await conn.execute<ResultSetHeader>(
            "INSERT INTO applicants (cnic, cnic_digits, full_name, created_by) VALUES (?, ?, ?, ?)",
            [a.cnic, a.digits, a.name, userIds["op.ahmed"]]
          );
          appIds.push(ins.insertId);
        }
      }

      const entries = [
        { appIdx: 0, cat: "Learner Licence", challan: "CH-2026-001", method: "Bank", daysAgo: 0, user: "op.ahmed" },
        { appIdx: 0, cat: "Renewal Licence", challan: "CH-2026-002", method: "Online", daysAgo: 0, user: "op.ahmed" },
        { appIdx: 1, cat: "Learner Licence", challan: "CH-2026-003", method: "Online", daysAgo: 0, user: "admin.tariq" },
        { appIdx: 2, cat: "Duplicate Licence", challan: "CH-2026-004", method: "Bank", daysAgo: 1, user: "op.ahmed" },
        { appIdx: 3, cat: "International Driving Permit", challan: "CH-2026-005", method: "Online", daysAgo: 3, user: "op.ahmed" },
        { appIdx: 1, cat: "Permanent LTV/HTV Licence", challan: "CH-2026-006", method: "Bank", daysAgo: 7, user: "admin.tariq" },
      ];

      for (let i = 0; i < entries.length; i++) {
        const e = entries[i];
        const cat = catMap.get(e.cat)!;
        const receipt = `RCP-DEV-${String(i + 1).padStart(4, "0")}`;
        const [ins] = await conn.execute<ResultSetHeader>(
          `INSERT INTO fee_transactions
            (receipt_no, applicant_id, licence_category_id, category_name_snapshot, fee_amount,
             challan_number, payment_method, transaction_date, entered_by, status)
           VALUES (?, ?, ?, ?, ?, ?, ?, DATE_SUB(NOW(), INTERVAL ? DAY), ?, 'ACTIVE')`,
          [
            receipt,
            appIds[e.appIdx],
            cat.id,
            e.cat,
            cat.fee.toFixed(2),
            e.challan,
            e.method,
            e.daysAgo,
            userIds[e.user],
          ]
        );
        await conn.execute(
          `INSERT INTO transaction_audit_logs (transaction_id, action, performed_by, reason, new_values)
           VALUES (?, 'CREATE', ?, 'Development seed data', ?)`,
          [ins.insertId, userIds[e.user], JSON.stringify({ challan: e.challan, fee: cat.fee })]
        );
      }
    }
  });

  await resetPool();
  console.log("=== Development Seed Complete ===");
  console.log("Sample usernames: superadmin, admin.tariq, op.ahmed, viewer.sara");
  console.log(`Generated password for newly created seed users: ${devPassword}`);
}

main().catch((err) => {
  console.error("Seed failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
