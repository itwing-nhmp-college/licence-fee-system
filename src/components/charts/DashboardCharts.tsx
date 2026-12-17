"use client";

import React from "react";
import { formatCurrency } from "@/lib/client-export";

export function DailyCollectionChart({
  data,
}: {
  data: { day: string; total_amount: number; online_amount: number; bank_amount: number; tx_count: number }[];
}) {
  if (!data || data.length === 0) {
    return (
      <div className="h-56 flex items-center justify-center text-sm text-slate-400">
        No active fee entries recorded in this date window.
      </div>
    );
  }

  const maxVal = Math.max(...data.map((d) => Number(d.total_amount)), 1);

  return (
    <div className="space-y-3">
      <div className="h-56 flex items-end gap-2 pt-6 pb-2 px-2 border-b border-slate-200 overflow-x-auto">
        {data.map((item) => {
          const total = Number(item.total_amount);
          const online = Number(item.online_amount);
          const bank = Number(item.bank_amount);
          const heightPct = Math.max(4, Math.round((total / maxVal) * 100));
          const onlinePct = total > 0 ? Math.round((online / total) * 100) : 0;
          const bankPct = 100 - onlinePct;

          return (
            <div
              key={item.day}
              className="flex-1 min-w-[34px] flex flex-col items-center gap-1.5 group h-full justify-end"
              title={`${item.day}: ${formatCurrency(total)} (${item.tx_count} tx | Online: ${formatCurrency(online)} | Bank: ${formatCurrency(bank)})`}
            >
              <span className="text-[10px] font-semibold text-slate-600 opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap">
                {Number(total).toLocaleString()}
              </span>
              <div
                className="w-full max-w-[36px] rounded-t-md overflow-hidden flex flex-col justify-end bg-slate-100 transition-all"
                style={{ height: `${heightPct}%` }}
              >
                <div style={{ height: `${onlinePct}%` }} className="bg-sky-500 w-full" />
                <div style={{ height: `${bankPct}%` }} className="bg-[#102a56] w-full" />
              </div>
              <span className="text-[10px] text-slate-500 whitespace-nowrap">
                {item.day.slice(5)}
              </span>
            </div>
          );
        })}
      </div>
      <div className="flex items-center justify-end gap-4 text-xs text-slate-600">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-xs bg-[#102a56]" /> Bank
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-xs bg-sky-500" /> Online
        </span>
      </div>
    </div>
  );
}

export function CategoryBreakdownChart({
  data,
}: {
  data: { category_name: string; total_amount: number; tx_count: number }[];
}) {
  if (!data || data.length === 0) {
    return (
      <div className="h-56 flex items-center justify-center text-sm text-slate-400">
        No category collections in selected period.
      </div>
    );
  }

  const maxVal = Math.max(...data.map((d) => Number(d.total_amount)), 1);

  return (
    <div className="space-y-3 max-h-64 overflow-y-auto pr-1">
      {data.map((cat) => {
        const amt = Number(cat.total_amount);
        const pct = Math.max(3, Math.round((amt / maxVal) * 100));
        return (
          <div key={cat.category_name} className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-800 truncate pr-2">
                {cat.category_name}{" "}
                <span className="text-slate-400 font-normal">({cat.tx_count})</span>
              </span>
              <span className="font-semibold text-[#102a56] shrink-0">
                {formatCurrency(amt)}
              </span>
            </div>
            <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-[#102a56] rounded-full transition-all"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function PaymentMethodComparisonChart({
  onlineAmount,
  bankAmount,
  onlineCount,
  bankCount,
}: {
  onlineAmount: number;
  bankAmount: number;
  onlineCount: number;
  bankCount: number;
}) {
  const total = onlineAmount + bankAmount;
  const onlinePct = total > 0 ? Math.round((onlineAmount / total) * 100) : 0;
  const bankPct = total > 0 ? 100 - onlinePct : 0;

  return (
    <div className="space-y-5">
      <div className="h-4 w-full rounded-full bg-slate-100 overflow-hidden flex">
        {total > 0 ? (
          <>
            <div
              className="bg-sky-500 h-full transition-all"
              style={{ width: `${onlinePct}%` }}
              title={`Online: ${onlinePct}%`}
            />
            <div
              className="bg-[#102a56] h-full transition-all"
              style={{ width: `${bankPct}%` }}
              title={`Bank: ${bankPct}%`}
            />
          </>
        ) : (
          <div className="w-full h-full bg-slate-200" />
        )}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="p-3.5 rounded-lg border border-sky-100 bg-sky-50/50">
          <div className="flex items-center gap-2 text-xs font-semibold text-sky-900">
            <span className="w-2.5 h-2.5 rounded-full bg-sky-500" /> Online ({onlinePct}%)
          </div>
          <div className="text-base font-bold text-slate-900 mt-1">
            {formatCurrency(onlineAmount)}
          </div>
          <div className="text-xs text-slate-500 mt-0.5">{onlineCount} transactions</div>
        </div>

        <div className="p-3.5 rounded-lg border border-blue-100 bg-blue-50/50">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#102a56]">
            <span className="w-2.5 h-2.5 rounded-full bg-[#102a56]" /> Bank ({bankPct}%)
          </div>
          <div className="text-base font-bold text-slate-900 mt-1">
            {formatCurrency(bankAmount)}
          </div>
          <div className="text-xs text-slate-500 mt-0.5">{bankCount} transactions</div>
        </div>
      </div>
    </div>
  );
}

export function MonthlyTrendsChart({
  data,
}: {
  data: { month_key: string; month_label: string; total_amount: number; tx_count: number }[];
}) {
  if (!data || data.length === 0) {
    return (
      <div className="h-52 flex items-center justify-center text-sm text-slate-400">
        No monthly trend records available yet.
      </div>
    );
  }

  const maxVal = Math.max(...data.map((d) => Number(d.total_amount)), 1);

  return (
    <div className="h-52 flex items-end gap-3 pt-6 pb-2 px-2 border-b border-slate-200 overflow-x-auto">
      {data.map((m) => {
        const amt = Number(m.total_amount);
        const pct = Math.max(5, Math.round((amt / maxVal) * 100));
        return (
          <div
            key={m.month_key}
            className="flex-1 min-w-[48px] flex flex-col items-center gap-1.5 h-full justify-end group"
            title={`${m.month_label}: ${formatCurrency(amt)} (${m.tx_count} transactions)`}
          >
            <span className="text-[10px] font-semibold text-slate-600 opacity-0 group-hover:opacity-100 transition-opacity">
              {amt.toLocaleString()}
            </span>
            <div
              className="w-full max-w-[40px] bg-gradient-to-t from-[#102a56] to-[#2563eb] rounded-t-md transition-all"
              style={{ height: `${pct}%` }}
            />
            <span className="text-[10px] text-slate-500 whitespace-nowrap">{m.month_label}</span>
          </div>
        );
      })}
    </div>
  );
}
