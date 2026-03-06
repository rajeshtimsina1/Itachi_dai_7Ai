import { NextResponse } from "next/server";
import { getMongoDb } from "../../../../lib/mongo";

export const dynamic = "force-dynamic";

const TX_COL = "transactions";
const WD_COL = "withdrawals";

const NEPAL_OFFSET_MIN = 345; // +05:45

function toUtcFromNepalLocalMidnight(dateYMD: string): Date {
  // dateYMD: YYYY-MM-DD interpreted as Nepal local midnight
  const [y,m,d] = dateYMD.split("-").map((x)=>Number(x));
  const local = new Date(Date.UTC(y, (m||1)-1, d||1, 0, 0, 0, 0)); // treat as UTC midnight first
  // convert "UTC midnight" to "Nepal midnight" by subtracting offset
  return new Date(local.getTime() - NEPAL_OFFSET_MIN*60*1000);
}

function formatYMDNepal(dUtc: Date): string {
  const t = dUtc.getTime() + NEPAL_OFFSET_MIN*60*1000;
  const d = new Date(t);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth()+1).padStart(2,"0");
  const day = String(d.getUTCDate()).padStart(2,"0");
  return `${y}-${m}-${day}`;
}

function startOfTodayNepalUtc(nowUtc: Date): Date {
  return toUtcFromNepalLocalMidnight(formatYMDNepal(nowUtc));
}

function addDaysUtc(d: Date, days: number): Date {
  return new Date(d.getTime() + days*24*60*60*1000);
}

function startOfWeekNepalUtc(nowUtc: Date): Date {
  // week starts Monday (Nepal local)
  const todayStart = startOfTodayNepalUtc(nowUtc);
  const tLocal = todayStart.getTime() + NEPAL_OFFSET_MIN*60*1000;
  const local = new Date(tLocal);
  // local is at Nepal midnight represented in UTC fields
  const dow = local.getUTCDay(); // 0 Sun ... 1 Mon
  const diff = (dow === 0 ? 6 : dow - 1); // days since Monday
  return addDaysUtc(todayStart, -diff);
}

function startOfMonthNepalUtc(nowUtc: Date): Date {
  const ymd = formatYMDNepal(nowUtc);
  const [y,m] = ymd.split("-").map(Number);
  const first = `${y}-${String(m).padStart(2,"0")}-01`;
  return toUtcFromNepalLocalMidnight(first);
}

function startOfLastMonthNepalUtc(nowUtc: Date): Date {
  const ymd = formatYMDNepal(nowUtc);
  let [y,m] = ymd.split("-").map(Number);
  m -= 1;
  if (m <= 0) { m = 12; y -= 1; }
  const first = `${y}-${String(m).padStart(2,"0")}-01`;
  return toUtcFromNepalLocalMidnight(first);
}

function endExclusiveFromNepalDate(endYMD: string): Date {
  // endYMD inclusive day -> end exclusive next day Nepal midnight
  const endStart = toUtcFromNepalLocalMidnight(endYMD);
  return addDaysUtc(endStart, 1);
}

function pickRange(nowUtc: Date, params: URLSearchParams) {
  const range = (params.get("range") || "month").toLowerCase();
  const startParam = params.get("start") || "";
  const endParam = params.get("end") || "";

  let startUtc: Date;
  let endUtcExcl: Date;

  if (range === "today") {
    startUtc = startOfTodayNepalUtc(nowUtc);
    endUtcExcl = addDaysUtc(startUtc, 1);
  } else if (range === "yesterday") {
    endUtcExcl = startOfTodayNepalUtc(nowUtc);
    startUtc = addDaysUtc(endUtcExcl, -1);
  } else if (range === "week") {
    startUtc = startOfWeekNepalUtc(nowUtc);
    endUtcExcl = addDaysUtc(startOfTodayNepalUtc(nowUtc), 1);
  } else if (range === "last_month") {
    startUtc = startOfLastMonthNepalUtc(nowUtc);
    endUtcExcl = startOfMonthNepalUtc(nowUtc);
  } else if (range === "custom" && startParam && endParam) {
    startUtc = toUtcFromNepalLocalMidnight(startParam);
    endUtcExcl = endExclusiveFromNepalDate(endParam);
  } else {
    // default: this month
    startUtc = startOfMonthNepalUtc(nowUtc);
    endUtcExcl = addDaysUtc(startOfTodayNepalUtc(nowUtc), 1);
  }

  return { range, startUtc, endUtcExcl, startParam, endParam };
}

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const nowUtc = new Date();
    const { range, startUtc, endUtcExcl } = pickRange(nowUtc, url.searchParams);

    const db = await getMongoDb();
    const txCol = db.collection(TX_COL);
    const wdCol = db.collection(WD_COL);

    const matchTx: any = {
      status: 3,
      createdAt: {
        $gte: startUtc.toISOString(),
        $lt: endUtcExcl.toISOString(),
      },
    };

    const txAgg = await txCol
      .aggregate([
        { $match: matchTx },
        {
          $group: {
            _id: "$paymentMethod",
            gross: { $sum: { $ifNull: ["$amount", 0] } },
            count: { $sum: 1 },
            verifiedCount: { $sum: { $cond: [{ $eq: ["$verified", true] }, 1, 0] } },
          },
        },
      ])
      .toArray();

    const byMethod: any = {
      googleorapple: { amount: 0, count: 0, verifiedCount: 0 },
      paypal: { amount: 0, count: 0, verifiedCount: 0 },
      cashapp: { amount: 0, count: 0, verifiedCount: 0 },
    };

    for (const row of txAgg) {
      const k = String(row?._id || "");
      if (!byMethod[k]) continue;
      byMethod[k] = {
        amount: Number(row?.gross || 0),
        count: Number(row?.count || 0),
        verifiedCount: Number(row?.verifiedCount || 0),
      };
    }

    const inTotal =
      byMethod.googleorapple.amount + byMethod.paypal.amount + byMethod.cashapp.amount;

    const wdAgg = await wdCol
      .aggregate([
        {
          $match: {
            createdAt: {
              $gte: startUtc.toISOString(),
              $lt: endUtcExcl.toISOString(),
            },
          },
        },
        { $group: { _id: "all", amount: { $sum: { $ifNull: ["$amount", 0] } }, count: { $sum: 1 } } },
      ])
      .toArray();

    const wdTotal = Number(wdAgg?.[0]?.amount || 0);
    const wdCount = Number(wdAgg?.[0]?.count || 0);

    const balance = inTotal - wdTotal;

    return NextResponse.json({
      ok: true,
      range,
      window: { startUtc: startUtc.toISOString(), endUtcExcl: endUtcExcl.toISOString() },
      in: { total: inTotal, byMethod },
      withdrawals: { total: wdTotal, count: wdCount },
      balance,
      timezone: "Asia/Kathmandu",
      successStatus: 3,
    });
  } catch (e: any) {
    return NextResponse.json(
      { ok: false, error: e?.message || "Failed to load summary" },
      { status: 500 }
    );
  }
}
