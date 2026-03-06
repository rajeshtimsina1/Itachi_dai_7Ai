import { SignJWT } from "jose";
import { cookies } from "next/headers";
import { mustGetEnv } from "./env";

const COOKIE_NAME = "joyce_admin";

const secretKey = () =>
  new TextEncoder().encode(mustGetEnv("ADMIN_JWT_SECRET"));

function isSecureCookie() {
  // ✅ secure cookie only in production (HTTPS)
  return process.env.NODE_ENV === "production";
}

export async function setAdminSession(role: "admin" | "master") {
  const token = await new SignJWT({ role })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("12h")
    .sign(secretKey());

  const c = await cookies();
  c.set(COOKIE_NAME, token, {
    httpOnly: true,
    secure: isSecureCookie(),
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 12,
  });
}

export async function clearAdminSession() {
  const c = await cookies();
  c.set(COOKIE_NAME, "", {
    httpOnly: true,
    secure: isSecureCookie(),
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
}
