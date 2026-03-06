export function mustGetEnv(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing required env: ${name}`);
  return v;
}

export function getEnv(name: string, fallback: string): string {
  const v = process.env[name];
  return v === undefined || v === null || v === "" ? fallback : v;
}

export function parseCSVIntList(v: string): number[] {
  return v
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => Number(s))
    .filter((n) => Number.isFinite(n));
}
