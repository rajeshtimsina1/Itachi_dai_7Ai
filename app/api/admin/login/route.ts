import { NextResponse } from "next/server";
import { mustGetEnv } from "../../../../lib/env";
import { setAdminSession } from "../../../../lib/adminAuth";

export async function POST(req: Request) {
  try {
    const { password } = await req.json();

    if (!password) {
      return NextResponse.json(
        { ok: false, error: "Password required" },
        { status: 400 }
      );
    }

    const adminPw = mustGetEnv("ADMIN_PASSWORD");
    const masterPw = process.env.MASTER_PASSWORD?.trim(); // optional env

    // ✅ Prefer master if matches
    if (masterPw && password === masterPw) {
      await setAdminSession("master");
      return NextResponse.json({ ok: true, role: "master" });
    }

    // ✅ Admin login
    if (password === adminPw) {
      await setAdminSession("admin");
      return NextResponse.json({ ok: true, role: "admin" });
    }

    return NextResponse.json(
      { ok: false, error: "Invalid password" },
      { status: 401 }
    );
  } catch (e: any) {
    return NextResponse.json(
      { ok: false, error: e?.message || "Failed" },
      { status: 500 }
    );
  }
}
