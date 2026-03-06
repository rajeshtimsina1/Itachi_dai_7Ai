import { NextResponse } from "next/server";
import { listTx, updateTx } from "../../../../lib/store";

export const dynamic = "force-dynamic";

type Body = {
  orderId?: string; // UI sends this
  id?: string; // optional local id
  orderNo?: string; // optional provider orderNo
  payUrl?: string; // optional payUrl
  verified?: boolean; // checkbox state
};

function pickString(v: any) {
  const s = String(v ?? "").trim();
  return s ? s : "";
}

export async function POST(req: Request) {
  try {
    const body = (await req.json().catch(() => null)) as Body | null;

    const orderId = pickString(body?.orderId);
    const id = pickString(body?.id);
    const orderNo = pickString(body?.orderNo);
    const payUrl = pickString(body?.payUrl);

    // ✅ IMPORTANT: manual verified only
    const verified = body?.verified === true;

    if (!orderId && !id && !orderNo && !payUrl) {
      return NextResponse.json(
        { ok: false, error: "Missing identifier (orderId/id/orderNo/payUrl)" },
        { status: 400 }
      );
    }

    // Find local tx by multiple strategies
    const all = await listTx({
      onlySuccessful: false,
      successStatuses: [3],
    });

    const found =
      (id ? all.find((t: any) => String(t?.id || "") === id) : null) ||
      (orderNo
        ? all.find((t: any) => String(t?.orderNo || "") === orderNo)
        : null) ||
      (payUrl
        ? all.find((t: any) => String(t?.payUrl || "") === payUrl)
        : null) ||
      // orderId from UI is usually orderNo or fallback id
      (orderId
        ? all.find(
            (t: any) =>
              String(t?.orderNo || "") === orderId ||
              String(t?.id || "") === orderId
          )
        : null) ||
      null;

    if (!found?.id) {
      return NextResponse.json(
        { ok: false, error: "Transaction not found" },
        { status: 404 }
      );
    }

    // ✅ ONLY update the manual flag — do not touch status/orderNo/paidAt/etc
    await updateTx(String(found.id), { verified } as any);

    return NextResponse.json({ ok: true, verified });
  } catch (e: any) {
    return NextResponse.json(
      { ok: false, error: e?.message || "Verify failed" },
      { status: 500 }
    );
  }
}
