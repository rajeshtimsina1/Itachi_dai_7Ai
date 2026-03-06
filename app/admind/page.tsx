"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Button, Card } from "../../components/ui";

type Tx = {
  orderId: string;
  createdAt: string;
  uid: string;
  amount: string | number;
  status?: string | number;
  url: string;
  verified?: boolean;
  method?: string;
};

const FEE = 0.3;
const API_TX = "/api/admin/transactions";
const API_VERIFY = "/api/admin/verify";
const API_LOGOUT = "/api/admin/logout";

// ✅ FIX: use UTC date so it matches the backend timestamps (ISO ...Z)
function todayYMD() {
  return new Date().toISOString().slice(0, 10); // YYYY-MM-DD in UTC
}

function toNumber(v: any) {
  const n = typeof v === "number" ? v : Number(String(v ?? "").trim());
  return Number.isFinite(n) ? n : 0;
}

function netAmount(v: any) {
  const net = toNumber(v) - FEE;
  return Math.max(0, Math.round(net * 100) / 100);
}

function fmtUSD(v: number) {
  return `$${v.toFixed(2)}`;
}

function fmtTime(iso: string) {
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso;
  }
}

function methodLabel(m?: string) {
  const x = String(m || "").toLowerCase();
  if (!x) return "-";
  if (x === "googleorapple") return "Google / Apple Pay";
  if (x === "cashapp") return "CashApp";
  if (x === "paypal") return "PayPal";
  return x;
}

export default function AdminPage() {
  const [txs, setTxs] = useState<Tx[]>([]);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  // ✅ default to UTC today
  const [start, setStart] = useState(() => todayYMD());
  const [end, setEnd] = useState(() => todayYMD());

  const totalNet = useMemo(
    () => txs.reduce((sum, t) => sum + netAmount(t.amount), 0),
    [txs]
  );

  async function load(s = start, e = end) {
    setLoading(true);
    setErr(null);
    try {
      const qs = new URLSearchParams();
      qs.set("start", s || todayYMD());
      qs.set("end", e || todayYMD());

      const r = await fetch(`${API_TX}?${qs.toString()}`, {
        cache: "no-store",
      });
      const j = await r.json().catch(() => null);
      if (!r.ok) throw new Error(j?.error || `Failed ${r.status}`);

      const list: Tx[] = Array.isArray(j?.transactions) ? j.transactions : [];
      setTxs(list);
    } catch (e: any) {
      setErr(e?.message || "Failed to load transactions");
      setTxs([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const t = todayYMD();
    setStart(t);
    setEnd(t);
    load(t, t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ⚠️ Your verify endpoint no longer trusts client "verified" (it verifies from provider).
  // But we’ll keep the toggle for UI, and still call API_VERIFY.
  async function toggleVerified(orderId: string, next: boolean) {
    setTxs((prev) =>
      prev.map((t) => (t.orderId === orderId ? { ...t, verified: next } : t))
    );

    try {
      const r = await fetch(API_VERIFY, {
        method: "POST",
        headers: { "content-type": "application/json" },
        // keep payload compatible; backend can ignore `verified`
        body: JSON.stringify({ orderId, verified: next }),
      });
      const j = await r.json().catch(() => null);
      if (!r.ok) throw new Error(j?.error || "Failed to verify");
      // Optionally reload after verify
      await load(start, end);
    } catch (e: any) {
      setTxs((prev) =>
        prev.map((t) => (t.orderId === orderId ? { ...t, verified: !next } : t))
      );
      setErr(e?.message || "Failed to verify");
      setTimeout(() => setErr(null), 2000);
    }
  }

  function apply() {
    load(start, end);
  }

  function clearToToday() {
    const t = todayYMD();
    setStart(t);
    setEnd(t);
    load(t, t);
  }

  async function logout() {
    try {
      await fetch(API_LOGOUT, { method: "POST" });
    } catch {}
    window.location.href = "/admind/login";
  }

  return (
    <div className="mx-auto flex min-h-screen max-w-7xl flex-col px-4 py-8 sm:py-10">
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="text-2xl font-semibold">Admin Dashboard</div>
          <div className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Shows only successful transactions (money received).{" "}
            <span className="opacity-80">(${FEE.toFixed(2)} fee deducted)</span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <a
            href="/"
            className="text-sm font-medium text-slate-200/90 hover:text-white"
          >
            Player
          </a>
          <button
            onClick={logout}
            className="text-sm font-medium text-slate-200/90 hover:text-white"
          >
            Logout
          </button>
        </div>
      </div>

      <div className="mt-7 grid gap-4 lg:grid-cols-3">
        <Card className="p-5 sm:p-6">
          <div className="text-sm text-slate-500 dark:text-slate-400">
            Total received (filtered)
          </div>
          <div className="mt-1 text-3xl font-semibold">{fmtUSD(totalNet)}</div>
        </Card>

        <Card className="p-5 sm:p-6 lg:col-span-2">
          <div className="grid gap-4 sm:grid-cols-3 sm:items-end">
            <div>
              <div className="text-sm font-medium">Start date</div>
              <div className="mt-2">
                <input
                  type="date"
                  value={start}
                  onChange={(e) => setStart(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-slate-100 outline-none"
                />
              </div>
            </div>

            <div>
              <div className="text-sm font-medium">End date</div>
              <div className="mt-2">
                <input
                  type="date"
                  value={end}
                  onChange={(e) => setEnd(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-slate-100 outline-none"
                />
              </div>
            </div>

            <div className="flex items-center gap-3">
              <Button onClick={apply} disabled={loading}>
                {loading ? "Loading..." : "Apply"}
              </Button>
              <button
                onClick={clearToToday}
                className="text-sm font-medium text-slate-300 hover:text-white"
              >
                Today
              </button>
            </div>
          </div>
        </Card>
      </div>

      <div className="mt-6">
        <Card className="p-0 overflow-hidden">
          <div className="border-b border-slate-200/10 px-5 py-4">
            <div className="text-base font-semibold">
              Successful Transactions
            </div>
          </div>

          {err ? (
            <div className="px-5 py-3 text-sm text-red-300">{err}</div>
          ) : null}

          <div className="w-full overflow-x-auto">
            <table className="min-w-[1120px] w-full text-sm">
              <thead className="text-slate-400">
                <tr className="border-b border-slate-200/10">
                  <th className="px-5 py-3 text-left font-medium">Time</th>
                  <th className="px-5 py-3 text-left font-medium">Method</th>
                  <th className="px-5 py-3 text-left font-medium">UserId</th>
                  <th className="px-5 py-3 text-left font-medium">Amount</th>
                  <th className="px-5 py-3 text-left font-medium">Status</th>
                  <th className="px-5 py-3 text-left font-medium">Order</th>
                  <th className="px-5 py-3 text-left font-medium">Pay URL</th>
                  <th className="px-5 py-3 text-right font-medium">Verified</th>
                </tr>
              </thead>

              <tbody>
                {txs.map((t) => (
                  <tr key={t.orderId} className="border-b border-slate-200/10">
                    <td className="px-5 py-4 whitespace-nowrap">
                      {fmtTime(t.createdAt)}
                    </td>
                    <td className="px-5 py-4 whitespace-nowrap">
                      {methodLabel(t.method)}
                    </td>
                    <td className="px-5 py-4 whitespace-nowrap">{t.uid}</td>
                    <td className="px-5 py-4 whitespace-nowrap">
                      {fmtUSD(netAmount(t.amount))}
                    </td>
                    <td className="px-5 py-4 whitespace-nowrap">
                      <span className="inline-flex items-center rounded-full bg-emerald-950/40 px-3 py-1 text-xs font-semibold text-emerald-200 ring-1 ring-emerald-700/30">
                        Payment Successful
                      </span>
                    </td>
                    <td className="px-5 py-4 font-mono text-xs">{t.orderId}</td>
                    <td className="px-5 py-4">
                      <a
                        href={t.url}
                        target="_blank"
                        rel="noreferrer noopener"
                        className="text-blue-300 hover:text-blue-200"
                      >
                        Open
                      </a>
                    </td>
                    <td className="px-5 py-4 text-right">
                      <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={!!t.verified}
                          onChange={(e) =>
                            toggleVerified(t.orderId, e.target.checked)
                          }
                          className="h-4 w-4 accent-emerald-500"
                        />
                        <span className="text-xs text-slate-400">
                          {t.verified ? "Verified" : "Unverified"}
                        </span>
                      </label>
                    </td>
                  </tr>
                ))}

                {txs.length === 0 && !loading ? (
                  <tr>
                    <td className="px-5 py-8 text-slate-400" colSpan={8}>
                      No successful transactions found.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </div>
  );
}
