import { NextResponse } from "next/server";
import { bulkUpdateTx, listTx, mapTxIdsByPayUrls } from "../../../../lib/store";
import { listPayments, paymentStatusLabel } from "../../../../lib/provider";

export const dynamic = "force-dynamic";

function normalizeMethod(m: any) {
  const x = String(m || "")
    .trim()
    .toLowerCase();
  if (!x) return "";
  if (
    x.includes("google") ||
    x.includes("apple") ||
    x.includes("gpay") ||
    x.includes("apay")
  )
    return "googleorapple";
  if (x.includes("cashapp") || x === "cash") return "cashapp";
  if (x.includes("paypal")) return "paypal";
  return x;
}

function normUrl(u: any) {
  return String(u || "").trim();
}

function hasValidAdminToken(req: Request) {
  const want = (process.env.ADMIN_SYNC_TOKEN || "").trim();
  if (!want) return false;
  const got = (req.headers.get("x-admin-token") || "").trim();
  return got === want;
}

function hasAuthCookie(req: Request) {
  const cookie = req.headers.get("cookie") || "";
  return cookie.includes("joyce_admin=");
}

// provider may return createTime in different keys; keep it as string exactly
function pickProviderCreatedAt(row: any): string {
  const v =
    row?.createTime ??
    row?.create_time ??
    row?.createdAt ??
    row?.created_at ??
    row?.createDate ??
    row?.create_date ??
    "";
  return String(v || "").trim();
}

// Extract date "YYYY-MM-DD" from either ISO or "YYYY-MM-DD HH:mm:ss"
function dateKey(s: string): string {
  if (!s) return "";
  if (s.length >= 10 && s[4] === "-" && s[7] === "-") return s.slice(0, 10);
  return "";
}

// -------------------- Quick sync throttle --------------------
let lastQuickSyncAt = 0;

// ✅ Light sync: fetch latest successful (status=3) and update local store
// ✅ IMPORTANT: never set/overwrite "verified" here (admin controls it)
async function quickSyncLatestSuccesses() {
  const STATUS_SUCCESS = 3;
  const pageSize = Number(process.env.SYNC_PAGE_SIZE || "50");
  const pages = Number(process.env.SYNC_QUICK_PAGES || "2");
  const maxPages = Math.max(1, Math.min(pages, 5));

  // 1) Pull provider latest successes FIRST (small pages)
  const providerRows: any[] = [];
  for (let pageNo = 1; pageNo <= maxPages; pageNo++) {
    const resp: any = await listPayments({
      pageNo,
      pageSize,
      status: STATUS_SUCCESS,
    });

    const rows = Array.isArray(resp?.data)
      ? resp.data
      : Array.isArray(resp?.data?.data)
      ? resp.data.data
      : [];

    if (!Array.isArray(rows) || rows.length === 0) break;
    providerRows.push(...rows);
  }

  if (providerRows.length === 0) return 0;

  // 2) Collect payUrls we actually need to check locally
  const payUrls = Array.from(
    new Set(providerRows.map((r) => normUrl(r?.payUrl)).filter(Boolean))
  );

  if (payUrls.length === 0) return 0;

  // 3) Map local ids only for these payUrls (NO full scan)
  const localByPayUrl = await mapTxIdsByPayUrls(payUrls);

  // 4) Build patches
  const patches: Array<{ id: string; patch: any }> = [];
  const nowIso = new Date().toISOString();

  for (const row of providerRows) {
    const payUrl = normUrl(row?.payUrl);
    if (!payUrl) continue;

    const localIds = localByPayUrl.get(payUrl);
    if (!localIds || localIds.length === 0) continue;

    const statusNum = Number(row?.status);
    const statusLabel = paymentStatusLabel(statusNum);
    const providerCreatedAt = pickProviderCreatedAt(row);

    const patch = {
      // ✅ DO NOT TOUCH verified
      orderNo: row?.orderNo ? String(row.orderNo) : null,
      status: Number.isFinite(statusNum) ? statusNum : null,
      statusLabel,
      lastSyncAt: nowIso,
      paidAt: statusNum === 3 ? nowIso : null,
      providerCreatedAt: providerCreatedAt || null,
    } as any;

    for (const id of localIds) {
      patches.push({ id, patch });
    }
  }

  if (patches.length === 0) return 0;

  // 5) Apply updates in BULK (fast)
  await bulkUpdateTx(patches);

  return patches.length;
}

export async function GET(req: Request) {
  try {
    if (!hasAuthCookie(req) && !hasValidAdminToken(req)) {
      return NextResponse.json(
        { ok: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    // ✅ Keep existing behavior: sync happens on request,
    // but throttle so refresh spam doesn't repeat heavy work
    const now = Date.now();
    const cooldownMs = Number(process.env.SYNC_COOLDOWN_MS || "2000");
    if (now - lastQuickSyncAt > cooldownMs) {
      lastQuickSyncAt = now;
      await quickSyncLatestSuccesses();
    }

    const url = new URL(req.url);
    const start = url.searchParams.get("start") || ""; // YYYY-MM-DD
    const end = url.searchParams.get("end") || ""; // YYYY-MM-DD

    const SUCCESS_STATUSES = [3];

    const txs = await listTx({
      onlySuccessful: true,
      successStatuses: SUCCESS_STATUSES,
    });

    const transactions = txs
      .map((t: any) => {
        const ts =
          String(t.providerCreatedAt || "").trim() ||
          String(t.paidAt || "").trim() ||
          String(t.lastSyncAt || "").trim() ||
          String(t.createdAt || "").trim();

        return {
          orderId: String(t.orderNo ?? t.id ?? ""),
          createdAt: ts,
          createdDateKey: dateKey(ts),
          uid: String(t.uid ?? ""),
          amount: t.amount ?? 0,
          status: Number(t.status ?? 0),
          url: String(t.payUrl ?? ""),
          verified: t.verified === true,
          method: normalizeMethod(t.paymentMethod),
        };
      })
      .filter((x: any) => {
        if (!start || !end) return true;
        const d = x.createdDateKey || "";
        if (!d) return false;
        return d >= start && d <= end;
      })
      .sort((a: any, b: any) => {
        return String(b.createdAt).localeCompare(String(a.createdAt));
      });

    const cleaned = transactions.map(
      ({ createdDateKey, ...rest }: any) => rest
    );

    return NextResponse.json({
      ok: true,
      transactions: cleaned,
      _debug: {
        returned: cleaned.length,
        successStatuses: SUCCESS_STATUSES,
        usingProviderCreatedAt: true,
      },
    });
  } catch (e: any) {
    return NextResponse.json(
      { ok: false, error: e?.message || "Failed to load transactions" },
      { status: 500 }
    );
  }
}
