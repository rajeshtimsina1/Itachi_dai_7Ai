import { NextResponse } from "next/server";
import {
  createPaymentLink,
  listPaymentMethods,
  listPayments,
} from "../../../lib/provider";
import { addTx, newId, updateTx } from "../../../lib/store";
import { getEnv } from "../../../lib/env";

type Body = {
  method: "googleorapple" | "paypal" | "cashapp";
  amount: string;
  uid: string;
  gameId: number;
};

const SUPPORTED = new Set(["googleorapple", "paypal", "cashapp"]);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as Body;

    if (!SUPPORTED.has(body.method)) {
      return NextResponse.json(
        { ok: false, error: "Unsupported payment method" },
        { status: 400 }
      );
    }

    const amountNum = Number(body.amount);
    if (!Number.isFinite(amountNum) || amountNum <= 0) {
      return NextResponse.json(
        { ok: false, error: "Invalid amount" },
        { status: 400 }
      );
    }

    if (!body.uid?.trim()) {
      return NextResponse.json(
        { ok: false, error: "Invalid user id" },
        { status: 400 }
      );
    }

    if (!Number.isFinite(Number(body.gameId))) {
      return NextResponse.json(
        { ok: false, error: "Invalid game" },
        { status: 400 }
      );
    }

    const methods = await listPaymentMethods();
    const pm = methods.find((m) => m.name === body.method);
    if (!pm) {
      return NextResponse.json(
        { ok: false, error: `Provider missing method: ${body.method}` },
        { status: 400 }
      );
    }

    const cashappRequired = getEnv(
      "CASHAPP_REQUIRED_HOST",
      "https://www.xxpayus.com"
    );
    const maxAttempts = Number(getEnv("CASHAPP_MAX_ATTEMPTS", "12"));
    const delayMs = Number(getEnv("CASHAPP_RETRY_DELAY_MS", "220"));

    let url: string | null = null;

    if (body.method === "cashapp") {
      for (let i = 0; i < maxAttempts; i++) {
        const r = await createPaymentLink({
          paymentMethodId: pm.id,
          gameId: Number(body.gameId),
          amount: body.amount.trim(),
          uid: body.uid.trim(),
        });

        url = r.url;
        if (url && url.includes(cashappRequired)) break;

        await sleep(delayMs + Math.floor(Math.random() * 120));
      }

      if (!url) {
        return NextResponse.json(
          {
            ok: false,
            error: "CashApp channel unavailable (no pay URL returned)",
          },
          { status: 502 }
        );
      }

      if (!url.includes(cashappRequired)) {
        return NextResponse.json(
          {
            ok: false,
            error: `CashApp did not return required domain after ${maxAttempts} attempts. Try again.`,
          },
          { status: 503 }
        );
      }
    } else {
      const r = await createPaymentLink({
        paymentMethodId: pm.id,
        gameId: Number(body.gameId),
        amount: body.amount.trim(),
        uid: body.uid.trim(),
      });

      url = r.url;

      if (!url) {
        return NextResponse.json(
          { ok: false, error: "Provider did not return pay URL" },
          { status: 502 }
        );
      }
    }

    const id = newId();

    // ✅ Store link record BUT DO NOT MARK STATUS HERE
    await addTx({
      id,
      createdAt: new Date().toISOString(),
      uid: body.uid.trim(),
      gameId: Number(body.gameId),
      paymentMethod: body.method,
      paymentMethodId: pm.id,
      amount: amountNum,
      payUrl: url,
      orderNo: null,
      status: null, // ✅ always null at creation
      statusLabel: null,
      lastSyncAt: null,
      paidAt: null, // ✅ optional (sync will fill when success)
    } as any);

    // ✅ Best-effort: attach ONLY orderNo (no status!)
    try {
      const recent: any = await listPayments({ pageNo: 1, pageSize: 25 });
      const found = Array.isArray(recent?.data)
        ? recent.data.find((x: any) => x?.payUrl === url)
        : null;

      if (found?.orderNo) {
        await updateTx(id, {
          orderNo: String(found.orderNo),
          lastSyncAt: new Date().toISOString(),
        });
      }
    } catch {}

    return NextResponse.json({ ok: true, url, id });
  } catch (e: any) {
    return NextResponse.json(
      { ok: false, error: e?.message || "Failed" },
      { status: 500 }
    );
  }
}
