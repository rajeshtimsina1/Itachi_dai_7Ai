"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Badge, Button, Card, Select, Input } from "../components/ui";

type MethodKey = "googleorapple" | "paypal" | "cashapp";

function IconGoogle(props: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={props.className} aria-hidden="true">
      <path
        fill="#EA4335"
        d="M24 9.5c3.1 0 5.9 1.1 8.1 3l5.5-5.5C34.2 3.7 29.4 1.5 24 1.5 14.9 1.5 7.1 6.7 3.3 14.3l6.6 5.1C11.7 13.6 17.4 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.5 24.5c0-1.6-.1-2.7-.4-4H24v7.6h13.2c-.6 3-2.4 5.6-5.2 7.3l6.3 4.9c3.7-3.4 8.2-8.5 8.2-13.8z"
      />
      <path
        fill="#FBBC05"
        d="M9.9 28.6a14.6 14.6 0 0 1 0-9.2l-6.6-5.1a23.1 23.1 0 0 0 0 19.4l6.6-5.1z"
      />
      <path
        fill="#34A853"
        d="M24 46.5c5.4 0 10-1.8 13.4-4.9l-6.3-4.9c-1.7 1.2-4 2.1-7.1 2.1-6.6 0-12.3-4.1-14.1-9.9l-6.6 5.1C7.1 41.3 14.9 46.5 24 46.5z"
      />
    </svg>
  );
}

function IconApple(props: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={props.className} aria-hidden="true">
      <path
        fill="#ffffff"
        d="M16.7 13.3c0-2 1.6-3 1.7-3.1-1-1.4-2.5-1.6-3.1-1.6-1.3-.1-2.5.8-3.1.8-.6 0-1.6-.8-2.7-.8-1.4 0-2.6.8-3.3 2-1.4 2.3-.4 5.7 1 7.6.7.9 1.5 1.9 2.6 1.9 1 0 1.4-.7 2.7-.7s1.6.7 2.7.7c1.1 0 1.8-1 2.5-1.9.8-1.1 1.1-2.1 1.1-2.2-.1 0-2.1-.8-2.1-3.7z"
      />
      <path
        fill="#ffffff"
        d="M14.8 6.9c.6-.8 1-1.9.9-3-.9.1-2 .6-2.6 1.4-.6.7-1.1 1.8-1 2.9 1 .1 2-.5 2.7-1.3z"
      />
    </svg>
  );
}

function IconPayPal(props: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={props.className} aria-hidden="true">
      <path
        fill="#003087"
        d="M7.6 20.5H5.2a.9.9 0 0 1-.9-1.1l2.1-13a1.2 1.2 0 0 1 1.1-1h6.1c3.8 0 6 1.8 5.4 5.4-.5 3.3-2.6 5.1-6.1 5.1H9.6l-.8 4.6a1.2 1.2 0 0 1-1.2 1z"
      />
      <path
        fill="#009cde"
        d="M10 18.7H8.2l.3-1.7h3.1c2.9 0 4.7-1.3 5.2-4.1.3-1.8-.2-3.1-1.2-4a4.3 4.3 0 0 0-2-.9l.1-.6h2.3c3.8 0 6 1.8 5.4 5.4-.5 3.3-2.6 5.9-6.1 5.9H11l-.7 3.9a1.1 1.1 0 0 1-1.1.9H7.5l.2-1.2h1.6c.5 0 .9-.3 1-.8z"
      />
    </svg>
  );
}

function IconCashApp(props: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={props.className} aria-hidden="true">
      <rect x="2.5" y="2.5" width="19" height="19" rx="4" fill="#00D632" />
      <path
        d="M13.7 8.1c.8.2 1.3.7 1.4 1.6h-1.7c-.1-.4-.4-.6-.9-.6-.6 0-1 .2-1 .6 0 .3.2.5.7.6l.9.2c1.5.3 2.2.9 2.2 2.1 0 1.2-.8 2.1-2.2 2.3v1h-1.2v-1c-1.3-.2-2.2-1.1-2.3-2.4h1.7c.1.7.5 1 1.2 1 .7 0 1.1-.3 1.1-.7 0-.3-.2-.6-.8-.7l-1-.2c-1.4-.3-2.1-.9-2.1-2.1 0-1.1.8-2 2.2-2.2V7.5h1.2v.6z"
        fill="white"
      />
    </svg>
  );
}

const METHODS: {
  key: MethodKey;
  label: string;
  hint: string;
  icon: React.ReactNode;
}[] = [
  {
    key: "googleorapple",
    label: "Google / Apple Pay",
    hint: "Combined checkout",
    icon: (
      <div className="flex items-center gap-2">
        <IconGoogle className="h-5 w-5" />
        <div className="flex h-6 w-6 items-center justify-center rounded-md bg-black/80 dark:bg-black">
          <IconApple className="h-4 w-4" />
        </div>
      </div>
    ),
  },
  {
    key: "paypal",
    label: "PayPal",
    hint: "Pay with PayPal",
    icon: <IconPayPal className="h-6 w-6" />,
  },
  {
    key: "cashapp",
    label: "CashApp",
    hint: "CashApp pay link",
    icon: <IconCashApp className="h-6 w-6" />,
  },
];

export default function Page() {
  const [method, setMethod] = useState<MethodKey>("googleorapple");

  // ✅ amount is now custom input
  const [amount, setAmount] = useState("4.99");

  const [uid, setUid] = useState("");
  const [gameId, setGameId] = useState<number | "">("");
  const [games, setGames] = useState<{ id: number; name: string }[]>([]);
  const [loadingGames, setLoadingGames] = useState(false);

  const [busy, setBusy] = useState(false);
  const [payUrl, setPayUrl] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      setLoadingGames(true);
      setMsg(null);
      try {
        const r = await fetch("/api/meta", { cache: "no-store" });
        const j = await r.json();
        if (!r.ok) throw new Error(j?.error || "Failed to load");
        setGames(j.games || []);
        const first = (j.games || [])[0];
        setGameId(first?.id ?? "");
      } catch (e: any) {
        setMsg(e?.message || "Failed to load games");
      } finally {
        setLoadingGames(false);
      }
    })();
  }, []);

  // ✅ helper to gently normalize to .99 ending (optional but useful)
  function normalizeEnding99(input: string) {
    const s = String(input ?? "").trim();
    if (!s) return s;

    const n = Number(s);
    if (!Number.isFinite(n) || n <= 0) return s;

    // if already ends with .99 -> keep
    const two = n.toFixed(2);
    if (two.endsWith(".99")) return two;

    // force to .99: floor dollars + 0.99
    const dollars = Math.floor(n);
    return (dollars + 0.99).toFixed(2);
  }

  async function generate() {
    setBusy(true);
    setPayUrl(null);
    setMsg(null);
    try {
      if (!uid.trim()) throw new Error("Please enter Deposit UserId");

      const a = Number(amount);
      if (!Number.isFinite(a) || a <= 0)
        throw new Error("Enter a valid amount");

      if (!gameId) throw new Error("Select a game");

      const r = await fetch("/api/create-link", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          method,
          amount: amount.trim(),
          uid: uid.trim(),
          gameId,
        }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j?.error || "Failed to generate link");
      setPayUrl(j.url);
    } catch (e: any) {
      setMsg(e?.message || "Error");
    } finally {
      setBusy(false);
    }
  }

  function copy() {
    if (!payUrl) return;
    navigator.clipboard.writeText(payUrl);
    setMsg("Copied link ✅");
    setTimeout(() => setMsg(null), 2000);
  }

  function open() {
    if (!payUrl) return;
    window.open(payUrl, "_blank", "noopener,noreferrer");
  }

  return (
    <div className="mx-auto flex min-h-screen max-w-6xl flex-col px-4 py-8 sm:py-10">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-2xl bg-gradient-to-br from-blue-500 to-emerald-500 shadow-soft" />
          <div>
            <div className="text-lg font-semibold leading-tight">
              1Click PayIn
            </div>
            <div className="text-sm text-slate-500 dark:text-slate-400">
              Generate your deposit link instantly
            </div>
          </div>
        </div>
      </div>

      <div className="mt-7 sm:mt-8">
        <Card className="p-5 sm:p-6">
          <div className="text-base font-semibold">Deposit</div>
          <div className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Choose payment method, select amount, and enter your user id.
          </div>

          <div className="mt-6">
            <div className="text-sm font-medium">Payment method</div>

            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
              {METHODS.map((m) => (
                <button
                  key={m.key}
                  onClick={() => setMethod(m.key)}
                  className={[
                    "rounded-2xl border p-4 text-left transition",
                    "min-h-[88px] sm:min-h-[92px]",
                    method === m.key
                      ? "border-blue-400 bg-blue-50/60 dark:bg-blue-950/30"
                      : "border-slate-200 bg-white/60 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900/40 dark:hover:bg-slate-900/70",
                  ].join(" ")}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <div className="mt-0.5">{m.icon}</div>
                      <div>
                        <div className="font-semibold">{m.label}</div>
                        <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                          {m.hint}
                        </div>
                      </div>
                    </div>
                    {method === m.key ? (
                      <Badge tone="blue">Selected</Badge>
                    ) : (
                      <Badge>Tap</Badge>
                    )}
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div className="mt-6 grid gap-4 md:grid-cols-2">
            <div>
              <div className="text-sm font-medium">Deposit game</div>
              <div className="mt-2">
                <Select
                  value={gameId}
                  onChange={(e) => setGameId(Number(e.target.value))}
                  disabled={loadingGames || games.length === 0}
                >
                  {games.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                </Select>
              </div>
            </div>

            <div>
              <div className="text-sm font-medium">Deposit amount (USD)</div>
              <div className="mt-2">
                {/* ✅ CHANGED from Select to Input */}
                <Input
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  onBlur={() => setAmount((v) => normalizeEnding99(v))}
                  placeholder="e.g. 9.99"
                  inputMode="decimal"
                />
                <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Note: amount ending should be{" "}
                  <span className="font-semibold">.99</span> (example:{" "}
                  <span className="font-semibold">2.99</span>,{" "}
                  <span className="font-semibold">99.99</span>).
                </div>
              </div>
            </div>

            <div className="md:col-span-2">
              <div className="text-sm font-medium">User ID</div>
              <div className="mt-2">
                <Input
                  value={uid}
                  onChange={(e) => setUid(e.target.value)}
                  placeholder="Enter 4 digit Number"
                />
              </div>
            </div>
          </div>

          <div className="mt-6 flex flex-col items-start gap-3 sm:flex-row sm:items-center">
            <Button onClick={generate} disabled={busy || loadingGames}>
              {busy ? "Generating..." : "Generate Link"}
            </Button>
            {msg ? (
              <div className="text-sm text-slate-600 dark:text-slate-300">
                {msg}
              </div>
            ) : null}
          </div>

          {payUrl ? (
            <div className="mt-6 rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 dark:border-emerald-900/60 dark:bg-emerald-950/30">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <div className="font-semibold text-emerald-900 dark:text-emerald-200">
                    Deposit link ready
                  </div>
                  <div className="mt-1 break-all text-xs text-emerald-900/80 dark:text-emerald-200/80">
                    {payUrl}
                  </div>
                </div>

                <div className="flex gap-2 self-start">
                  <Button onClick={copy} variant="ghost" className="shrink-0">
                    Copy
                  </Button>
                  <Button onClick={open} variant="ghost" className="shrink-0">
                    Open
                  </Button>
                </div>
              </div>
            </div>
          ) : null}
        </Card>
      </div>

      <div className="mt-8 text-center text-xs text-slate-500 dark:text-slate-500">
        © {new Date().getFullYear()} 1Clcik Pay | 1clickpay.vip
      </div>
    </div>
  );
}
