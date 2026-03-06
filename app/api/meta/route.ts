import { NextResponse } from "next/server";
import { listGames, listPaymentMethods } from "../../../lib/provider";

export async function GET() {
  try {
    const games = await listGames();
    const methods = await listPaymentMethods();
    return NextResponse.json({ ok: true, games, methods });
  } catch (e: any) {
    return NextResponse.json(
      { ok: false, error: e?.message || "Failed" },
      { status: 500 }
    );
  }
}
