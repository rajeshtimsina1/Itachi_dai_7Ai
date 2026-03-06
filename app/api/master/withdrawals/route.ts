import { NextResponse } from "next/server";
import { getMongoDb } from "../../../../lib/mongo";

export const dynamic = "force-dynamic";

const WD_COL = "withdrawals";

type Withdrawal = {
  _id?: any;
  withdrawerName: string;
  amount: number;
  walletAddress: string;
  remarks?: string | null;
  createdAt: string; // ISO
};

function pickString(v: any) {
  const s = String(v ?? "").trim();
  return s ? s : "";
}

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const page = Math.max(1, Number(url.searchParams.get("page") || "1"));
    const pageSize = Math.min(100, Math.max(1, Number(url.searchParams.get("pageSize") || "25")));

    const startUtc = pickString(url.searchParams.get("startUtc"));
    const endUtcExcl = pickString(url.searchParams.get("endUtcExcl"));

    const q: any = {};
    if (startUtc && endUtcExcl) {
      q.createdAt = { $gte: startUtc, $lt: endUtcExcl };
    }

    const db = await getMongoDb();
    const col = db.collection<Withdrawal>(WD_COL);

    await Promise.allSettled([
      col.createIndex({ createdAt: -1 }),
      col.createIndex({ withdrawerName: 1 }),
    ]);

    const total = await col.countDocuments(q);
    const items = await col
      .find(q)
      .sort({ createdAt: -1 })
      .skip((page - 1) * pageSize)
      .limit(pageSize)
      .toArray();

    return NextResponse.json({
      ok: true,
      page,
      pageSize,
      total,
      items: items.map((x: any) => ({
        id: String(x._id),
        withdrawerName: x.withdrawerName,
        amount: x.amount,
        walletAddress: x.walletAddress,
        remarks: x.remarks || "",
        createdAt: x.createdAt,
      })),
    });
  } catch (e: any) {
    return NextResponse.json(
      { ok: false, error: e?.message || "Failed to list withdrawals" },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => null);

    const withdrawerName = pickString(body?.withdrawerName);
    const walletAddress = pickString(body?.walletAddress);
    const remarks = pickString(body?.remarks);
    const amount = Number(body?.amount);

    if (!withdrawerName) {
      return NextResponse.json({ ok: false, error: "Missing withdrawerName" }, { status: 400 });
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json({ ok: false, error: "Invalid amount" }, { status: 400 });
    }
    if (!walletAddress) {
      return NextResponse.json({ ok: false, error: "Missing walletAddress" }, { status: 400 });
    }

    const db = await getMongoDb();
    const col = db.collection<Withdrawal>(WD_COL);

    const doc: Withdrawal = {
      withdrawerName,
      amount,
      walletAddress,
      remarks: remarks || null,
      createdAt: new Date().toISOString(),
    };

    const r = await col.insertOne(doc as any);

    return NextResponse.json({
      ok: true,
      item: { ...doc, id: String(r.insertedId) },
    });
  } catch (e: any) {
    return NextResponse.json(
      { ok: false, error: e?.message || "Failed to create withdrawal" },
      { status: 500 }
    );
  }
}
