import { getEnv, mustGetEnv } from "./env";

type ProviderLoginResp = {
  code: number;
  msg: string;
  data?: { token: string };
};
type ProviderResp<T> = { code: number; msg: string; data: T; [k: string]: any };

export type PaymentMethod = { id: number; name: string };

let cachedToken: { token: string; at: number } | null = null;

function baseUrl() {
  return getEnv("PROVIDER_BASE_URL", "https://mch.7aipay.com").replace(
    /\/$/,
    ""
  );
}

async function providerFetch(
  path: string,
  init: RequestInit & { auth?: boolean } = {}
) {
  const url = baseUrl() + path;
  const headers = new Headers(init.headers || {});
  headers.set("accept", "application/json");
  if (init.auth) headers.set("token", await getToken());

  const res = await fetch(url, { ...init, headers, cache: "no-store" });
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    return { code: -1, msg: "Non-JSON response", raw: text };
  }
}

export async function login(): Promise<string> {
  const username = mustGetEnv("MCH_USERNAME");
  const password = mustGetEnv("MCH_PASSWORD");
  const googleCode = getEnv("MCH_GOOGLE_CODE", "");

  const json = (await providerFetch("/interface/mchLogin", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ username, password, googleCode }),
  })) as ProviderLoginResp;

  if (!json || json.code !== 0 || !json.data?.token) {
    throw new Error(`Provider login failed: ${json?.msg || "unknown error"}`);
  }

  cachedToken = { token: json.data.token, at: Date.now() };
  return json.data.token;
}

export async function getToken(): Promise<string> {
  const maxAgeMs = Number(getEnv("TOKEN_CACHE_MS", String(25 * 60 * 1000)));
  if (cachedToken && Date.now() - cachedToken.at < maxAgeMs)
    return cachedToken.token;
  return await login();
}

export async function listPaymentMethods(): Promise<PaymentMethod[]> {
  const json = (await providerFetch("/interface/merchant/trade/paymentMethod", {
    method: "GET",
    auth: true,
  })) as ProviderResp<any[]>;

  if (!json || json.code !== 0 || !Array.isArray(json.data)) {
    throw new Error(`paymentMethod failed: ${json?.msg || "unknown"}`);
  }

  // HAR shows fields: paymentMethod, paymentName
  return json.data
    .map((x: any) => ({
      id: Number(x.paymentMethod),
      name: String(x.paymentName || "")
        .toLowerCase()
        .trim(),
    }))
    .filter((x: any) => Number.isFinite(x.id) && x.name);
}

export async function listGames(): Promise<{ id: number; name: string }[]> {
  const json = (await providerFetch("/interface/merchant/game/listAll", {
    method: "GET",
    auth: true,
  })) as ProviderResp<any[]>;
  if (!json || json.code !== 0 || !Array.isArray(json.data))
    throw new Error(`listAll games failed: ${json?.msg || "unknown"}`);

  return json.data
    .map((g: any) => ({ id: Number(g.id), name: String(g.name || "") }))
    .filter((g: any) => Number.isFinite(g.id) && g.name);
}

export async function createPaymentLink(params: {
  paymentMethodId: number;
  gameId: number;
  amount: string;
  uid: string;
}): Promise<{ url: string | null }> {
  const json = (await providerFetch("/interface/merchant/trade/payment", {
    method: "POST",
    auth: true,
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      paymentMethod: params.paymentMethodId,
      gameId: params.gameId,
      amount: params.amount,
      uid: params.uid,
    }),
  })) as ProviderResp<{ url: string | null }>;

  if (!json || json.code !== 0)
    throw new Error(json?.msg || "Create payment failed");
  return { url: json.data?.url ?? null };
}

export async function listPayments(params: {
  pageNo: number;
  pageSize: number;
  startDate?: string | null;
  endDate?: string | null;
  status?: number | null; // ✅ add this
}) {
  return await providerFetch("/interface/merchant/trade/listPayment", {
    method: "POST",
    auth: true,
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      pageNo: params.pageNo,
      pageSize: params.pageSize,
      startDate: params.startDate ?? null,
      endDate: params.endDate ?? null,
      // ✅ include only if provided
      ...(params.status !== undefined && params.status !== null
        ? { status: params.status }
        : {}),
    }),
  });
}

/**
 * IMPORTANT: Based on mch.7aipay.com UI bundle mapping from HAR:
 * -1 lock-fail needs verify
 *  0 pending
 *  1 order placed waiting
 *  2 order failed
 *  3 SUCCESS ✅
 *  4 payment failed ❌
 */
export function paymentStatusLabel(status: number | null | undefined) {
  const s = Number(status);
  if (!Number.isFinite(s)) return "Unknown";
  switch (s) {
    case -1:
      return "Callback lock failed (needs verify)";
    case 0:
      return "Pending payment";
    case 1:
      return "Placed / waiting";
    case 2:
      return "Order failed";
    case 3:
      return "Payment successful";
    case 4:
      return "Payment failed";
    default:
      return `Status ${s}`;
  }
}

export function isPaymentSuccessful(status: number | null | undefined) {
  return Number(status) === 3;
}
