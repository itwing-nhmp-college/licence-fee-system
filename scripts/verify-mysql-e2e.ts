import assert from "node:assert/strict";
import { initializeDatabase } from "../src/lib/db/migrations";
import { getResolvedDbConnectionParams } from "../src/lib/config-vault";
import { resetPool } from "../src/lib/db/pool";
import { createCategory, listCategories } from "../src/services/categories.service";
import { submitFeeEntries } from "../src/services/data-entry.service";
import { getDashboardData } from "../src/services/dashboard.service";
import { getDailyCollectionReport, getDateRangeCollectionReport, getUserPerformanceReport } from "../src/services/reports.service";
import { voidTransaction } from "../src/services/transactions.service";
import { createUser } from "../src/services/users.service";
import type { AuthenticatedUser } from "../src/lib/types";
import { dbQuery } from "../src/lib/db/pool";
import type { RowDataPacket } from "mysql2/promise";

async function main() {
  const params = getResolvedDbConnectionParams();
  console.log(`Testing against MySQL ${params.host}:${params.port}/${params.database}...`);
  await initializeDatabase(params);

  const roles = await dbQuery<RowDataPacket[]>("SELECT id, name FROM roles");
  const adminRole = roles.find((r) => r.name === "Admin");
  assert(adminRole, "Admin role must exist");

  const uniqueSuffix = Date.now().toString().slice(-6);
  const actorId = await createUser(
    {
      fullName: `Verify Admin ${uniqueSuffix}`,
      username: `verify.admin.${uniqueSuffix}`,
      password: "VerifyPass123",
      email: `verify.${uniqueSuffix}@licence.local`,
      roleId: Number(adminRole.id),
      status: "ACTIVE",
    },
    1
  );

  const actor: AuthenticatedUser = {
    id: actorId,
    username: `verify.admin.${uniqueSuffix}`,
    fullName: `Verify Admin ${uniqueSuffix}`,
    email: `verify.${uniqueSuffix}@licence.local`,
    phoneNumber: null,
    roleId: Number(adminRole.id),
    roleName: "Admin",
    roleSlug: "admin",
    permissions: [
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
    status: "ACTIVE",
    sessionJti: "verify-jti",
  };

  const cat1Id = await createCategory(
    {
      categoryName: `Learner Test ${uniqueSuffix}`,
      feeAmount: 500,
      description: "Test category 1",
      status: "ACTIVE",
    },
    actorId
  );
  const cat2Id = await createCategory(
    {
      categoryName: `Renewal Test ${uniqueSuffix}`,
      feeAmount: 1000,
      description: "Test category 2",
      status: "ACTIVE",
    },
    actorId
  );

  const activeCats = await listCategories({ activeOnly: true });
  assert(activeCats.some((c) => Number(c.id) === cat1Id));

  const receipt = await submitFeeEntries(
    {
      cnic: `35202-${uniqueSuffix}1-1`,
      applicantName: "Test Applicant",
      rows: [
        { licenceCategoryId: cat1Id, challanNumber: `CH-V1-${uniqueSuffix}`, paymentMethod: "Bank" },
        { licenceCategoryId: cat2Id, challanNumber: `CH-V2-${uniqueSuffix}`, paymentMethod: "Online" },
      ],
    },
    actor
  );

  assert.equal(receipt.transactions.length, 2);
  assert.equal(receipt.grandTotal, 1500);

  // Void one transaction and confirm totals exclude voided entry
  await voidTransaction(receipt.transactions[1].id, "Verification test void", actor);

  const today = receipt.transactionDate.slice(0, 10);
  const daily = await getDailyCollectionReport(today);
  assert(daily.summary.grandTotalCollection >= 500);

  const dateRange = await getDateRangeCollectionReport({
    fromDate: today,
    toDate: today,
    enteredBy: actorId,
  });
  assert.equal(dateRange.summary.totalTransactions, 1);
  assert.equal(dateRange.summary.totalCollection, 500);

  const perf = await getUserPerformanceReport({
    fromDate: today,
    toDate: today,
    userId: actorId,
  });
  assert.equal(Number(perf.performance[0].total_fee_collected), 500);

  const dash = await getDashboardData({ preset: "today" });
  assert(dash.cards.todayTotalCollection >= 500);

  await resetPool();
  console.log("MySQL end-to-end verification passed!");
}

main().catch((err) => {
  console.error("E2E verification failed:", err);
  process.exit(1);
});
