import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { jwtVerify } from "jose";

const COOKIE_NAME = "joyce_admin";

function hasValidAdminToken(req: NextRequest) {
  const want = (process.env.ADMIN_SYNC_TOKEN || "").trim();
  if (!want) return false;
  const got = (req.headers.get("x-admin-token") || "").trim();
  return got === want;
}

async function readRoleFromCookie(
  token: string | undefined | null
): Promise<string> {
  try {
    if (!token) return "";
    const secretStr = String(process.env.ADMIN_JWT_SECRET || "").trim();
    if (!secretStr) return "";
    const secret = new TextEncoder().encode(secretStr);
    const { payload } = await jwtVerify(token, secret);
    return String((payload as any)?.role || "");
  } catch {
    return "";
  }
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // ✅ allow login page + login API without auth
  if (pathname === "/admind/login" || pathname === "/api/admin/login") {
    return NextResponse.next();
  }

  const needsAdmin =
    pathname.startsWith("/admind") || pathname.startsWith("/api/admin");
  const needsMaster =
    pathname.startsWith("/master") || pathname.startsWith("/api/master");

  if (!needsAdmin && !needsMaster) return NextResponse.next();

  // ✅ Allow server token bypass for maintenance endpoints (admin APIs only)
  if (
    pathname === "/api/admin/sync" ||
    pathname === "/api/admin/verify" ||
    pathname === "/api/admin/transactions"
  ) {
    if (hasValidAdminToken(req)) return NextResponse.next();
  }

  const token = req.cookies.get(COOKIE_NAME)?.value;

  // ✅ No cookie => redirect to login
  if (!token) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json(
        { ok: false, error: "Unauthorized" },
        { status: 401 }
      );
    }
    const url = req.nextUrl.clone();
    url.pathname = "/admind/login";
    url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }

  // ✅ Master-only gate
  if (needsMaster) {
    const role = await readRoleFromCookie(token);
    if (role !== "master") {
      if (pathname.startsWith("/api/")) {
        return NextResponse.json(
          { ok: false, error: "Forbidden (master only)" },
          { status: 403 }
        );
      }
      const url = req.nextUrl.clone();
      url.pathname = "/admind/login";
      url.searchParams.set("next", "/master");
      return NextResponse.redirect(url);
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/admind/:path*",
    "/api/admin/:path*",
    "/master/:path*",
    "/api/master/:path*",
  ],
};
