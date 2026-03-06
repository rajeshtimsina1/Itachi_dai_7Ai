import { NextResponse } from "next/server";
import { listPayments, paymentStatusLabel } from "../../../../lib/provider";
import { listTx, updateTx } from "../../../../lib/store";

export const dynamic = "force-dynamic";

function normUrl(u: any) {
  return String(u || "").trim();
}

function hasValidAdminToken(req: Request) {
  const want = (process.env.ADMIN_SYNC_TOKEN || "").trim();
  if (!want) return false;
  const got = (req.headers.get("x-admin-token") || "").trim();
  return got === want;
}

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

export async function POST(req: Request) {
  try {
    if (!hasValidAdminToken(req)) {
      return NextResponse.json(
        { ok: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    const url = new URL(req.url);
    const limit = Math.min(
      Math.max(Number(url.searchParams.get("limit") || "500"), 1),
      5000
    );

    const all = await listTx({ onlySuccessful: false, successStatuses: [3] });
    const targets = all.filter((t: any) => normUrl(t?.payUrl)).slice(0, limit);

    const localByPayUrl = new Map<string, string[]>();
    for (const t of targets) {
      const pu = normUrl(t.payUrl);
      if (!localByPayUrl.has(pu)) localByPayUrl.set(pu, []);
      localByPayUrl.get(pu)!.push(String(t.id));
    }

    const maxPages = Number(process.env.SYNC_MAX_PAGES || "30");
    const pageSize = Number(process.env.SYNC_PAGE_SIZE || "50");

    const STATUS_SUCCESS = 3;

    let updated = 0;
    let seenProviderRows = 0;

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

      seenProviderRows += rows.length;

      for (const row of rows) {
        const payUrl = normUrl(row?.payUrl);
        if (!payUrl) continue;

        const localIds = localByPayUrl.get(payUrl);
        if (!localIds || localIds.length === 0) continue;

        const statusNum = Number(row?.status);
        const statusLabel = paymentStatusLabel(statusNum);
        const providerCreatedAt = pickProviderCreatedAt(row);

        for (const id of localIds) {
          // ✅ DO NOT TOUCH verified
          await updateTx(id, {
            orderNo: row?.orderNo ? String(row.orderNo) : null,
            status: Number.isFinite(statusNum) ? statusNum : null,
            statusLabel,
            lastSyncAt: new Date().toISOString(),
            paidAt: statusNum === 3 ? new Date().toISOString() : null,
            providerCreatedAt: providerCreatedAt || null,
          } as any);
          updated++;
        }
      }

      if (updated >= targets.length) break;
    }

    return NextResponse.json({
      ok: true,
      checkedLocal: targets.length,
      seenProviderRows,
      updated,
      usedStatusFilter: 3,
    });
  } catch (e: any) {
    return NextResponse.json(
      { ok: false, error: e?.message || "Sync failed" },
      { status: 500 }
    );
  }
}
