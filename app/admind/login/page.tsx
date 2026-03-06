"use client";

import React, { useState } from "react";
import { Button, Card, Input } from "../../../components/ui";

export default function AdminLogin() {
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function login() {
    setBusy(true);
    setErr(null);
    try {
      const r = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ password }),
      });

      const j = await r.json();
      if (!r.ok) throw new Error(j?.error || "Login failed");

      // ✅ Redirect based on role
      const role = String(j?.role || "admin");
      window.location.href = role === "master" ? "/master" : "/admind";
    } catch (e: any) {
      setErr(e?.message || "Login failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-screen max-w-xl items-center justify-center px-4 py-12">
      <Card className="w-full p-6">
        <div className="text-lg font-semibold">Admin Login</div>
        <div className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Enter admin or master password to access dashboard.
        </div>

        <div className="mt-5">
          <div className="text-sm font-medium">Password</div>
          <div className="mt-2">
            <Input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && password && !busy) login();
              }}
            />
          </div>
        </div>

        <div className="mt-5 flex items-center gap-3">
          <Button onClick={login} disabled={busy || !password}>
            {busy ? "Signing in..." : "Sign in"}
          </Button>
          <a
            href="/"
            className="text-sm text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
          >
            ← Back
          </a>
        </div>

        {err ? <div className="mt-4 text-sm text-rose-600">{err}</div> : null}
      </Card>
    </div>
  );
}
