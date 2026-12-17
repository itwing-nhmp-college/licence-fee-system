import type { RowDataPacket } from "mysql2/promise";
import { dbQuery } from "@/lib/db/pool";

export type DashboardPreset = "today" | "yesterday" | "week" | "month" | "custom";

function formatLocalDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function resolveDateRange(
  preset: DashboardPreset,
  customFrom?: string,
  customTo?: string
): { fromDate: string; toDate: string } {
  const now = new Date();
  const today = formatLocalDate(now);

  if (preset === "yesterday") {
    const y = new Date(now);
    y.setDate(y.getDate() - 1);
    const d = formatLocalDate(y);
    return { fromDate: d, toDate: d };
  }

  if (preset === "week") {
    const w = new Date(now);
    const day = w.getDay();
    const diff = day === 0 ? 6 : day - 1; // Monday start
    w.setDate(w.getDate() - diff);
    return { fromDate: formatLocalDate(w), toDate: today };
  }

  if (preset === "month") {
    const mStart = new Date(now.getFullYear(), now.getMonth(), 1);
    return { fromDate: formatLocalDate(mStart), toDate: today };
  }

  if (preset === "custom" && customFrom && customTo) {
    return { fromDate: customFrom, toDate: customTo };
  }

  return { fromDate: today, toDate: today };
}

export async function getDashboardData(params: {
  preset: DashboardPreset;
  fromDate?: string;
  toDate?: string;
}) {
  const { fromDate, toDate } = resolveDateRange(params.preset, params.fromDate, params.toDate);
  const today = formatLocalDate(new Date());

  // 1. Today's fixed KPIs
  const todayRows = await dbQuery<RowDataPacket[]>(
    `SELECT COALESCE(SUM(fee_amount), 0) AS total_collection,
            COUNT(*) AS total_transactions,
            COUNT(DISTINCT applicant_id) AS total_applicants
     FROM fee_transactions
     WHERE status = 'ACTIVE' AND DATE(transaction_date) = ?`,
    [today]
  );

  // 2. Period-filtered KPIs (drives Online, Bank, filtered summary)
  const periodRows = await dbQuery<RowDataPacket[]>(
    `SELECT COALESCE(SUM(fee_amount), 0) AS total_collection,
            COUNT(*) AS total_transactions,
            COUNT(DISTINCT applicant_id) AS total_applicants,
            COALESCE(SUM(CASE WHEN payment_method = 'Online' THEN fee_amount ELSE 0 END), 0) AS online_collection,
            COALESCE(SUM(CASE WHEN payment_method = 'Bank' THEN fee_amount ELSE 0 END), 0) AS bank_collection,
            SUM(CASE WHEN payment_method = 'Online' THEN 1 ELSE 0 END) AS online_count,
            SUM(CASE WHEN payment_method = 'Bank' THEN 1 ELSE 0 END) AS bank_count
     FROM fee_transactions
     WHERE status = 'ACTIVE' AND DATE(transaction_date) BETWEEN ? AND ?`,
    [fromDate, toDate]
  );

  const voidPeriodRows = await dbQuery<RowDataPacket[]>(
    `SELECT COUNT(*) AS void_count
     FROM fee_transactions
     WHERE status = 'VOID' AND DATE(transaction_date) BETWEEN ? AND ?`,
    [fromDate, toDate]
  );

  // 3. Global counts
  const metaRows = await dbQuery<RowDataPacket[]>(
    `SELECT
       (SELECT COUNT(*) FROM licence_categories WHERE status = 'ACTIVE' AND is_deleted = 0) AS active_categories,
       (SELECT COUNT(*) FROM applicants) AS total_applicants`
  );

  // 4. Daily collection series (if range is single day, show last 14 days for useful trend; otherwise show the selected range)
  const dailyRangeFrom =
    fromDate === toDate
      ? (() => {
          const d = new Date(`${toDate}T00:00:00`);
          d.setDate(d.getDate() - 13);
          return formatLocalDate(d);
        })()
      : fromDate;

  const dailySeries = await dbQuery<RowDataPacket[]>(
    `SELECT DATE_FORMAT(DATE(transaction_date), '%Y-%m-%d') AS day,
            COALESCE(SUM(fee_amount), 0) AS total_amount,
            COALESCE(SUM(CASE WHEN payment_method = 'Online' THEN fee_amount ELSE 0 END), 0) AS online_amount,
            COALESCE(SUM(CASE WHEN payment_method = 'Bank' THEN fee_amount ELSE 0 END), 0) AS bank_amount,
            COUNT(*) AS tx_count
     FROM fee_transactions
     WHERE status = 'ACTIVE' AND DATE(transaction_date) BETWEEN ? AND ?
     GROUP BY DATE(transaction_date)
     ORDER BY day ASC`,
    [dailyRangeFrom, toDate]
  );

  // 5. Category-wise collection chart for selected range
  const categoryBreakdown = await dbQuery<RowDataPacket[]>(
    `SELECT category_name_snapshot AS category_name,
            COALESCE(SUM(fee_amount), 0) AS total_amount,
            COUNT(*) AS tx_count
     FROM fee_transactions
     WHERE status = 'ACTIVE' AND DATE(transaction_date) BETWEEN ? AND ?
     GROUP BY category_name_snapshot
     ORDER BY total_amount DESC`,
    [fromDate, toDate]
  );

  // 6. Monthly collection trends (last 12 months)
  const monthlyTrends = await dbQuery<RowDataPacket[]>(
    `SELECT DATE_FORMAT(transaction_date, '%Y-%m') AS month_key,
            DATE_FORMAT(transaction_date, '%b %Y') AS month_label,
            COALESCE(SUM(fee_amount), 0) AS total_amount,
            COALESCE(SUM(CASE WHEN payment_method = 'Online' THEN fee_amount ELSE 0 END), 0) AS online_amount,
            COALESCE(SUM(CASE WHEN payment_method = 'Bank' THEN fee_amount ELSE 0 END), 0) AS bank_amount,
            COUNT(*) AS tx_count
     FROM fee_transactions
     WHERE status = 'ACTIVE' AND transaction_date >= DATE_SUB(CURDATE(), INTERVAL 11 MONTH)
     GROUP BY month_key, month_label
     ORDER BY month_key ASC`
  );

  // 7. Recent active transactions
  const recentTransactions = await dbQuery<RowDataPacket[]>(
    `SELECT ft.id, ft.receipt_no, a.full_name AS applicant_name, a.cnic,
            ft.category_name_snapshot, ft.fee_amount, ft.challan_number,
            ft.payment_method, ft.transaction_date, u.full_name AS entered_by_name
     FROM fee_transactions ft
     INNER JOIN applicants a ON a.id = ft.applicant_id
     INNER JOIN users u ON u.id = ft.entered_by
     WHERE ft.status = 'ACTIVE'
     ORDER BY ft.transaction_date DESC, ft.id DESC
     LIMIT 8`
  );

  const todaySummary = todayRows[0] || {};
  const periodSummary = periodRows[0] || {};
  const meta = metaRows[0] || {};

  return {
    filter: {
      preset: params.preset,
      fromDate,
      toDate,
      today,
    },
    cards: {
      todayTotalCollection: Number(todaySummary.total_collection || 0),
      todayTotalTransactions: Number(todaySummary.total_transactions || 0),
      todayTotalApplicants: Number(todaySummary.total_applicants || 0),
      periodTotalCollection: Number(periodSummary.total_collection || 0),
      periodTotalTransactions: Number(periodSummary.total_transactions || 0),
      periodTotalApplicants: Number(periodSummary.total_applicants || 0),
      onlineCollection: Number(periodSummary.online_collection || 0),
      bankCollection: Number(periodSummary.bank_collection || 0),
      onlineCount: Number(periodSummary.online_count || 0),
      bankCount: Number(periodSummary.bank_count || 0),
      activeLicenceCategories: Number(meta.active_categories || 0),
      totalRegisteredApplicants: Number(meta.total_applicants || 0),
      voidedInPeriod: Number(voidPeriodRows[0]?.void_count || 0),
    },
    charts: {
      dailySeries,
      dailySeriesRange: { fromDate: dailyRangeFrom, toDate },
      categoryBreakdown,
      paymentMethodComparison: [
        {
          method: "Online",
          amount: Number(periodSummary.online_collection || 0),
          count: Number(periodSummary.online_count || 0),
        },
        {
          method: "Bank",
          amount: Number(periodSummary.bank_collection || 0),
          count: Number(periodSummary.bank_count || 0),
        },
      ],
      monthlyTrends,
    },
    recentTransactions,
  };
}
