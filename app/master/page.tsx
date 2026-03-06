"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Button, Card, Input, Select, Badge } from "../../components/ui";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";

// -------------------- Types --------------------
type ChartTooltipItem = {
  value?: number | string;
  dataKey?: string | number;
};

type ChartTooltipProps = {
  active?: boolean;
  payload?: ChartTooltipItem[];
  label?: string | number;
};

type QuickKey =
  | "today"
  | "yesterday"
  | "week"
  | "month"
  | "last_month"
  | "custom";

type MethodKey = "cashapp" | "paypal" | "googleorapple";

type SummaryResponse = {
  ok: boolean;
  range: QuickKey | string;
  window: { startUtc: string; endUtcExcl: string };
  in: {
    total: number;
    byMethod: Record<
      string,
      { count?: number; verifiedCount?: number; amount?: number }
    >;
  };
  withdrawals: { total: number; count: number };
  balance: number;
  error?: string;
};

type Withdrawal = {
  id: string;
  createdAt: string;
  withdrawerName: string;
  amount: number;
  walletAddress: string;
  remarks?: string;
};

type WithdrawalsResponse = {
  ok: boolean;
  items?: Withdrawal[];
  error?: string;
};

type ChartRow = {
  gateway: string;
  verified: number;
  unverified: number;
  total: number;
  amount: number;
};

// -------------------- Helpers --------------------
function fmtMoney(n: number | string | null | undefined): string {
  const x = Number(n ?? 0);
  return x.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function fmtDate(s: string | null | undefined): string {
  if (!s) return "";
  return String(s).replace("T", " ").replace("Z", " UTC");
}

const QUICK: { key: QuickKey; label: string }[] = [
  { key: "today", label: "Today" },
  { key: "yesterday", label: "Yesterday" },
  { key: "week", label: "This Week" },
  { key: "month", label: "This Month" },
  { key: "last_month", label: "Last Month" },
  { key: "custom", label: "Custom" },
];

function methodLabel(k: MethodKey | string): string {
  if (k === "googleorapple") return "Apple / Google Pay";
  if (k === "paypal") return "PayPal";
  if (k === "cashapp") return "Cash App";
  return k;
}

// ✅ Tooltip renderer (typed, version-agnostic, no Recharts TooltipProps mismatch)
function ChartTooltip({
  active,
  payload,
  label,
}: ChartTooltipProps): React.ReactElement | null {
  if (!active || !payload || payload.length === 0) return null;

  const total = payload.reduce((sum, p) => sum + (Number(p.value) || 0), 0);
  const v = payload.find((p) => p.dataKey === "verified")?.value ?? 0;
  const u = payload.find((p) => p.dataKey === "unverified")?.value ?? 0;

  return (
    <div className="rounded-2xl border border-white/10 bg-slate-950/90 px-4 py-3 text-xs text-slate-100 shadow-2xl backdrop-blur">
      <div className="mb-2 text-sm font-semibold">{String(label ?? "")}</div>
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-6">
          <span className="text-slate-300">Total</span>
          <span className="font-semibold">{total}</span>
        </div>
        <div className="flex items-center justify-between gap-6">
          <span className="text-emerald-300">Verified</span>
          <span className="font-semibold">{Number(v)}</span>
        </div>
        <div className="flex items-center justify-between gap-6">
          <span className="text-blue-300">Unverified</span>
          <span className="font-semibold">{Number(u)}</span>
        </div>
      </div>
    </div>
  );
}

// -------------------- Page --------------------
export default function MasterPage(): React.ReactElement {
  const [range, setRange] = useState<QuickKey>("month");
  const [start, setStart] = useState<string>("");
  const [end, setEnd] = useState<string>("");

  const [summary, setSummary] = useState<SummaryResponse | null>(null);
  const [withdrawals, setWithdrawals] = useState<Withdrawal[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [err, setErr] = useState<string>("");

  // withdrawal form
  const [wName, setWName] = useState<string>("");
  const [wAmt, setWAmt] = useState<string>("");
  const [wAddr, setWAddr] = useState<string>("");
  const [wRemarks, setWRemarks] = useState<string>("");
  const [savingW, setSavingW] = useState<boolean>(false);

  const canCustom = range === "custom" && Boolean(start) && Boolean(end);

  const summaryUrl = useMemo(() => {
    const params = new URLSearchParams();
    params.set("range", range);
    if (range === "custom") {
      if (start) params.set("start", start);
      if (end) params.set("end", end);
    }
    return `/api/master/summary?${params.toString()}`;
  }, [range, start, end]);

  async function load(): Promise<void> {
    setLoading(true);
    setErr("");
    try {
      const r = await fetch(summaryUrl, { cache: "no-store" });
      const j = (await r.json()) as SummaryResponse;

      if (!j.ok) throw new Error(j.error || "Failed");
      setSummary(j);

      const u = new URL("/api/master/withdrawals", window.location.origin);
      u.searchParams.set("page", "1");
      u.searchParams.set("pageSize", "25");
      u.searchParams.set("startUtc", j.window.startUtc);
      u.searchParams.set("endUtcExcl", j.window.endUtcExcl);

      const wr = await fetch(u.toString(), { cache: "no-store" });
      const wj = (await wr.json()) as WithdrawalsResponse;

      if (!wj.ok) throw new Error(wj.error || "Failed to load withdrawals");
      setWithdrawals(wj.items || []);
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (range === "custom" && !canCustom) return;
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [range, start, end]);

  async function addWithdrawal(): Promise<void> {
    setSavingW(true);
    setErr("");
    try {
      const amount = Number(String(wAmt).trim());
      const r = await fetch("/api/master/withdrawals", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          withdrawerName: wName.trim(),
          amount,
          walletAddress: wAddr.trim(),
          remarks: wRemarks.trim(),
        }),
      });

      const j = (await r.json()) as { ok: boolean; error?: string };
      if (!j.ok) throw new Error(j.error || "Failed to add withdrawal");

      setWName("");
      setWAmt("");
      setWAddr("");
      setWRemarks("");

      await load();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed");
    } finally {
      setSavingW(false);
    }
  }

  const byMethod = summary?.in?.byMethod || {};

  const chartData: ChartRow[] = useMemo(() => {
    const pick: MethodKey[] = ["cashapp", "paypal", "googleorapple"];
    return pick.map((k) => {
      const v = byMethod?.[k] || {};
      const total = Number(v.count || 0);
      const verified = Number(v.verifiedCount || 0);
      const unverified = Math.max(0, total - verified);

      return {
        gateway: methodLabel(k),
        verified,
        unverified,
        total,
        amount: Number(v.amount || 0),
      };
    });
  }, [byMethod]);

  const chartIsEmpty = chartData.every((d) => d.total === 0);

  // ✅ Net balance (after 14% platform fees)
  const netBalance = summary ? summary.balance * (1 - 0.14) : 0;

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 to-white px-3 py-5 sm:px-4 sm:py-6 dark:from-slate-950 dark:to-slate-950">
      <div className="mx-auto max-w-6xl space-y-4 sm:space-y-5">
        {/* Header */}
        <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold text-slate-900 dark:text-white">
              Master Dashboard
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Track IN by method and withdrawals.
            </p>
          </div>

          <div className="flex w-full flex-col gap-2 md:w-auto md:flex-row md:items-center">
            <Select
              value={range}
              onChange={(e: React.ChangeEvent<HTMLSelectElement>) =>
                setRange(e.target.value as QuickKey)
              }
              className="w-full md:w-48"
            >
              {QUICK.map((x) => (
                <option key={x.key} value={x.key}>
                  {x.label}
                </option>
              ))}
            </Select>

            {range === "custom" && (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 md:flex md:gap-2">
                <Input
                  type="date"
                  value={start}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                    setStart(e.target.value)
                  }
                />
                <Input
                  type="date"
                  value={end}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                    setEnd(e.target.value)
                  }
                />
              </div>
            )}

            <Button
              onClick={load}
              className="w-full md:w-auto"
              disabled={loading || (range === "custom" && !canCustom)}
            >
              {loading ? "Loading..." : "Refresh"}
            </Button>
          </div>
        </div>

        {/* Error */}
        {err ? (
          <Card className="p-4">
            <div className="text-sm text-rose-600">{err}</div>
          </Card>
        ) : null}

        {/* Top stats */}
        <div className="grid gap-3 sm:gap-4 md:grid-cols-3">
          <Card className="p-4">
            <div className="text-sm text-slate-500 dark:text-slate-400">
              Total IN
            </div>
            <div className="mt-2 text-2xl font-semibold text-slate-900 dark:text-white">
              {summary ? fmtMoney(summary.in.total) : "-"}
            </div>
            <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              status=3 payments in selected range
            </div>
          </Card>

          <Card className="p-4">
            <div className="text-sm text-slate-500 dark:text-slate-400">
              Withdrawals
            </div>
            <div className="mt-2 text-2xl font-semibold text-slate-900 dark:text-white">
              {summary ? fmtMoney(summary.withdrawals.total) : "-"}
            </div>
            <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {summary ? `${summary.withdrawals.count} record(s)` : ""}
            </div>
          </Card>

          <Card className="p-4">
            <div className="text-sm text-slate-500 dark:text-slate-400">
              Balance
            </div>
            <div className="mt-2 text-2xl font-semibold text-slate-900 dark:text-white">
              {summary ? fmtMoney(summary.balance) : "-"}
            </div>
            <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              IN - Withdrawals
            </div>

            {/* ✅ Added Net Balance (after 14% platform fees) */}
            <div className="mt-3 border-t border-slate-200/60 pt-3 text-sm dark:border-slate-800/70">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Net Balance
              </div>
              <div className="mt-1 text-lg font-semibold text-slate-900 dark:text-white">
                {summary ? fmtMoney(netBalance) : "-"}
              </div>
              <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                after deducting 14% platform fees
              </div>
            </div>
          </Card>
        </div>

        {/* Method cards */}
        <div className="grid gap-3 sm:gap-4 md:grid-cols-3">
          <Card className="p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0 text-sm font-medium text-slate-800 dark:text-slate-200">
                Apple / Google Pay
              </div>
              <Badge tone="blue">
                {(byMethod.googleorapple?.count as number | undefined) || 0} tx
              </Badge>
            </div>
            <div className="mt-2 text-xl font-semibold text-slate-900 dark:text-white">
              {summary ? fmtMoney(byMethod.googleorapple?.amount || 0) : "-"}
            </div>
            <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              verified:{" "}
              {(byMethod.googleorapple?.verifiedCount as number | undefined) ||
                0}
            </div>
          </Card>

          <Card className="p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0 text-sm font-medium text-slate-800 dark:text-slate-200">
                PayPal
              </div>
              {/* ✅ Badge tone allowed by your component type */}
              <Badge tone="green">
                {(byMethod.paypal?.count as number | undefined) || 0} tx
              </Badge>
            </div>
            <div className="mt-2 text-xl font-semibold text-slate-900 dark:text-white">
              {summary ? fmtMoney(byMethod.paypal?.amount || 0) : "-"}
            </div>
            <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              verified:{" "}
              {(byMethod.paypal?.verifiedCount as number | undefined) || 0}
            </div>
          </Card>

          <Card className="p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0 text-sm font-medium text-slate-800 dark:text-slate-200">
                Cash App
              </div>
              <Badge tone="slate">
                {(byMethod.cashapp?.count as number | undefined) || 0} tx
              </Badge>
            </div>
            <div className="mt-2 text-xl font-semibold text-slate-900 dark:text-white">
              {summary ? fmtMoney(byMethod.cashapp?.amount || 0) : "-"}
            </div>
            <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              verified:{" "}
              {(byMethod.cashapp?.verifiedCount as number | undefined) || 0}
            </div>
          </Card>
        </div>

        {/* Withdrawals + form */}
        <div className="grid gap-3 sm:gap-4 md:grid-cols-2">
          <Card className="p-4">
            <div className="text-sm font-medium text-slate-800 dark:text-slate-200">
              Add Withdrawal
            </div>
            <div className="mt-3 grid gap-2">
              <Input
                placeholder="Withdrawer name"
                value={wName}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                  setWName(e.target.value)
                }
              />
              <Input
                placeholder="Amount"
                value={wAmt}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                  setWAmt(e.target.value)
                }
              />
              <Input
                placeholder="USDT wallet address"
                value={wAddr}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                  setWAddr(e.target.value)
                }
              />
              <Input
                placeholder="Remarks (optional)"
                value={wRemarks}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                  setWRemarks(e.target.value)
                }
              />
              <div className="pt-1">
                <Button
                  onClick={addWithdrawal}
                  disabled={
                    savingW ||
                    !wName.trim() ||
                    !wAddr.trim() ||
                    !String(wAmt).trim()
                  }
                  className="w-full sm:w-auto"
                >
                  {savingW ? "Saving..." : "Save Withdrawal"}
                </Button>
              </div>
            </div>
          </Card>

          <Card className="p-4">
            <div className="flex flex-col gap-1 md:flex-row md:items-center md:justify-between">
              <div className="text-sm font-medium text-slate-800 dark:text-slate-200">
                Recent Withdrawals
              </div>
              {summary ? (
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Window: {fmtDate(summary.window.startUtc)} →{" "}
                  {fmtDate(summary.window.endUtcExcl)}
                </div>
              ) : null}
            </div>

            <div className="mt-3 overflow-auto rounded-lg border border-slate-200/60 dark:border-slate-800/70">
              <table className="min-w-[720px] w-full text-left text-sm">
                <thead className="sticky top-0 bg-white/95 text-xs text-slate-500 dark:bg-slate-900/80 dark:text-slate-400">
                  <tr>
                    <th className="py-2 pr-3 pl-3">Time</th>
                    <th className="py-2 pr-3">Name</th>
                    <th className="py-2 pr-3">Amount</th>
                    <th className="py-2 pr-3">Wallet</th>
                    <th className="py-2 pr-3">Remarks</th>
                  </tr>
                </thead>
                <tbody>
                  {withdrawals.length === 0 ? (
                    <tr>
                      <td
                        className="py-3 pl-3 text-slate-500 dark:text-slate-400"
                        colSpan={5}
                      >
                        No withdrawals in this range.
                      </td>
                    </tr>
                  ) : (
                    withdrawals.map((w) => (
                      <tr
                        key={w.id}
                        className="border-t border-slate-200/60 dark:border-slate-800/70"
                      >
                        <td className="py-2 pr-3 pl-3 whitespace-nowrap">
                          {fmtDate(w.createdAt)}
                        </td>
                        <td className="py-2 pr-3">{w.withdrawerName}</td>
                        <td className="py-2 pr-3 whitespace-nowrap">
                          {fmtMoney(w.amount)}
                        </td>
                        <td
                          className="py-2 pr-3 max-w-[240px] truncate"
                          title={w.walletAddress}
                        >
                          {w.walletAddress}
                        </td>
                        <td className="py-2 pr-3">{w.remarks || ""}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </div>

        {/* Chart */}
        <Card className="p-0 overflow-hidden">
          <div className="relative">
            <div className="bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 px-4 py-4 sm:px-6 sm:py-5">
              <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="text-base font-semibold text-white">
                    Transactions by Payment Gateway
                  </div>
                  <div className="text-xs text-slate-300">
                    X-axis: gateway • Y-axis: transactions (count)
                  </div>
                </div>
                <div className="text-xs text-slate-300">
                  Range: {summary ? summary.range : range}
                </div>
              </div>

              <div className="mt-4 rounded-2xl border border-white/10 bg-slate-950/40 p-3 shadow-[0_0_60px_rgba(0,0,0,0.45)] backdrop-blur sm:p-4">
                <div className="relative h-64 w-full sm:h-80">
                  {chartIsEmpty && (
                    <div className="absolute inset-0 z-10 flex items-center justify-center">
                      <div className="rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-2 text-sm text-slate-200 backdrop-blur">
                        No transactions in this range.
                      </div>
                    </div>
                  )}

                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={chartData}
                      margin={{ top: 10, right: 18, left: 0, bottom: 10 }}
                      barCategoryGap="26%"
                    >
                      <defs>
                        <linearGradient
                          id="gradVerified"
                          x1="0"
                          y1="0"
                          x2="0"
                          y2="1"
                        >
                          <stop
                            offset="0%"
                            stopColor="#34d399"
                            stopOpacity={0.95}
                          />
                          <stop
                            offset="100%"
                            stopColor="#10b981"
                            stopOpacity={0.35}
                          />
                        </linearGradient>

                        <linearGradient
                          id="gradUnverified"
                          x1="0"
                          y1="0"
                          x2="0"
                          y2="1"
                        >
                          <stop
                            offset="0%"
                            stopColor="#60a5fa"
                            stopOpacity={0.95}
                          />
                          <stop
                            offset="100%"
                            stopColor="#3b82f6"
                            stopOpacity={0.35}
                          />
                        </linearGradient>
                      </defs>

                      <CartesianGrid
                        stroke="rgba(255,255,255,0.12)"
                        strokeDasharray="4 4"
                      />
                      <XAxis
                        dataKey="gateway"
                        tick={{ fill: "rgba(226,232,240,0.8)", fontSize: 12 }}
                        axisLine={{ stroke: "rgba(255,255,255,0.12)" }}
                        tickLine={{ stroke: "rgba(255,255,255,0.12)" }}
                        interval={0}
                        height={42}
                      />
                      <YAxis
                        tick={{ fill: "rgba(226,232,240,0.75)", fontSize: 12 }}
                        axisLine={{ stroke: "rgba(255,255,255,0.12)" }}
                        tickLine={{ stroke: "rgba(255,255,255,0.12)" }}
                        allowDecimals={false}
                      />

                      <Tooltip
                        content={(props) => (
                          <ChartTooltip {...(props as any)} />
                        )}
                      />
                      <Legend
                        wrapperStyle={{
                          color: "rgba(226,232,240,0.8)",
                          fontSize: 12,
                        }}
                      />

                      <Bar
                        dataKey="unverified"
                        name="Unverified"
                        stackId="a"
                        fill="url(#gradUnverified)"
                        radius={[0, 0, 12, 12]}
                        minPointSize={2}
                      />
                      <Bar
                        dataKey="verified"
                        name="Verified"
                        stackId="a"
                        fill="url(#gradVerified)"
                        radius={[12, 12, 0, 0]}
                        minPointSize={2}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                <div className="mt-3 grid gap-2 sm:grid-cols-3">
                  {chartData.map((d) => (
                    <div
                      key={d.gateway}
                      className="rounded-2xl border border-white/10 bg-slate-950/35 p-3 text-sm text-slate-100 backdrop-blur"
                    >
                      <div className="font-semibold">{d.gateway}</div>
                      <div className="mt-1 text-xs text-slate-300">
                        total:{" "}
                        <span className="font-semibold text-white">
                          {d.total}
                        </span>
                        {"  "}•{"  "}
                        verified:{" "}
                        <span className="font-semibold text-emerald-300">
                          {d.verified}
                        </span>
                        {"  "}•{"  "}
                        unverified:{" "}
                        <span className="font-semibold text-blue-300">
                          {d.unverified}
                        </span>
                      </div>
                      <div className="mt-1 text-xs text-slate-300">
                        amount:{" "}
                        <span className="font-semibold text-white">
                          {fmtMoney(d.amount)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="h-2 bg-slate-950" />
          </div>
        </Card>

        {/* Notes */}
        <Card className="p-4">
          <div className="flex flex-col gap-1 md:flex-row md:items-center md:justify-between">
            <div className="text-sm font-medium text-slate-800 dark:text-slate-200">
              Notes
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Login with MASTER_PASSWORD to access /master.
            </div>
          </div>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-600 dark:text-slate-300">
            <li>IN totals are based on provider success status = 3.</li>
            <li>Balance = IN - Withdrawals.</li>
          </ul>
        </Card>
      </div>
    </div>
  );
}
