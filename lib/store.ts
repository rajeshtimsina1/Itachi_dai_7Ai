import fs from "fs";
import path from "path";
import crypto from "crypto";
import { getEnv } from "./env";
import { getMongoDb } from "./mongo";

export type Tx = {
  id: string;
  createdAt: string;

  uid: string;
  gameId: number;

  paymentMethod: "cashapp" | "paypal" | "googleorapple";
  paymentMethodId: number;

  amount: number;
  payUrl: string;

  orderNo?: string | null;

  // Provider status (for mch listPayment)
  status?: number | null;
  statusLabel?: string | null;

  // When we last synced/verified with provider
  lastSyncAt?: string | null;

  // When it was actually paid (if known)
  paidAt?: string | null;

  // Provider created time (string from provider, kept as-is)
  providerCreatedAt?: string | null;

  // Manual verification by admin checkbox
  verified?: boolean;
  verifiedAt?: string | null;
};

type Store = { tx: Tx[] };

// ---------- Local JSON fallback (dev/emergency) ----------
function dataDir() {
  return getEnv("DATA_DIR", path.join(process.cwd(), "data"));
}
function filePath() {
  return path.join(dataDir(), "store.json");
}
function ensure() {
  const dir = dataDir();
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  const fp = filePath();
  if (!fs.existsSync(fp))
    fs.writeFileSync(fp, JSON.stringify({ tx: [] }, null, 2));
}
function readStore(): Store {
  ensure();
  try {
    const parsed = JSON.parse(fs.readFileSync(filePath(), "utf-8"));
    return parsed && Array.isArray(parsed.tx) ? parsed : { tx: [] };
  } catch {
    return { tx: [] };
  }
}
function writeStore(s: Store) {
  ensure();
  fs.writeFileSync(filePath(), JSON.stringify(s, null, 2));
}

// ---------- Mongo ----------
const TX_COL = "transactions";
const META_COL = "_meta";

function mongoEnabled() {
  return !!String(process.env.MONGODB_URI || "").trim();
}

// ✅ run once per Node process
let _indexesPromise: Promise<void> | null = null;
let _migratePromise: Promise<void> | null = null;

async function ensureMongoIndexes() {
  if (_indexesPromise) return _indexesPromise;

  _indexesPromise = (async () => {
    const db = await getMongoDb();
    const col = db.collection(TX_COL);
    await Promise.allSettled([
      col.createIndex({ id: 1 }, { unique: true }),
      col.createIndex({ orderNo: 1 }),
      col.createIndex({ payUrl: 1 }), // important for fast payUrl lookups
      col.createIndex({ status: 1, createdAt: -1 }),
      col.createIndex({ paymentMethod: 1, createdAt: -1 }),
      col.createIndex({ verified: 1, createdAt: -1 }),
    ]);
  })();

  return _indexesPromise;
}

async function maybeMigrateLocalJsonToMongo() {
  if (!mongoEnabled()) return;
  const auto = String(getEnv("MONGODB_AUTO_MIGRATE", "1")).trim() !== "0";
  if (!auto) return;

  if (_migratePromise) return _migratePromise;

  _migratePromise = (async () => {
    const fp = filePath();
    if (!fs.existsSync(fp)) return;

    const db = await getMongoDb();

    type MetaDoc = { _id: string; createdAt?: Date; [k: string]: any };
    const meta = db.collection<MetaDoc>(META_COL);

    const markerId = "storejson_migrated_v1";
    const already = await meta.findOne({ _id: markerId });
    if (already) return;

    const local = readStore();
    const tx = Array.isArray(local.tx) ? local.tx : [];
    if (tx.length === 0) {
      await meta.updateOne(
        { _id: markerId },
        { $set: { at: new Date() } },
        { upsert: true }
      );
      return;
    }

    const col = db.collection(TX_COL);
    const ops = tx.map((t) => ({
      updateOne: {
        filter: { id: t.id },
        update: { $setOnInsert: t, $set: {} },
        upsert: true,
      },
    }));

    const chunkSize = 500;
    for (let i = 0; i < ops.length; i += chunkSize) {
      const chunk = ops.slice(i, i + chunkSize);
      await col.bulkWrite(chunk, { ordered: false });
    }

    await meta.updateOne(
      { _id: markerId },
      { $set: { at: new Date(), count: tx.length } },
      { upsert: true }
    );
  })();

  return _migratePromise;
}

async function mongoAddTx(tx: Tx) {
  await ensureMongoIndexes();
  await maybeMigrateLocalJsonToMongo();
  const db = await getMongoDb();
  const col = db.collection<Tx>(TX_COL);
  await col.updateOne({ id: tx.id }, { $setOnInsert: tx }, { upsert: true });
}

async function mongoUpdateTx(id: string, patch: Partial<Tx>) {
  await ensureMongoIndexes();
  await maybeMigrateLocalJsonToMongo();
  const db = await getMongoDb();
  const col = db.collection<Tx>(TX_COL);
  await col.updateOne({ id }, { $set: patch });
}

async function mongoListTx(opts: {
  startDate?: string;
  endDate?: string;
  onlySuccessful?: boolean;
  successStatuses: number[];
}) {
  await ensureMongoIndexes();
  await maybeMigrateLocalJsonToMongo();
  const db = await getMongoDb();
  const col = db.collection<Tx>(TX_COL);

  const q: any = {};
  if (opts.onlySuccessful) {
    q.status = { $in: (opts.successStatuses || []).map((x) => Number(x)) };
  }

  // Keep compatibility with old behavior: filter by createdAt (ISO) if provided
  if (opts.startDate || opts.endDate) {
    const range: any = {};
    if (opts.startDate)
      range.$gte = new Date(opts.startDate + "T00:00:00.000Z").toISOString();
    if (opts.endDate)
      range.$lte = new Date(opts.endDate + "T23:59:59.999Z").toISOString();
    q.createdAt = range;
  }

  return await col.find(q).sort({ createdAt: -1 }).toArray();
}

// ✅ NEW: fast lookup only for needed payUrls (no full scan)
async function mongoMapIdsByPayUrls(payUrls: string[]) {
  await ensureMongoIndexes();
  await maybeMigrateLocalJsonToMongo();
  const db = await getMongoDb();
  const col = db.collection<Tx>(TX_COL);

  const uniq = Array.from(
    new Set(payUrls.map((x) => String(x || "").trim()).filter(Boolean))
  );
  const map = new Map<string, string[]>();
  if (uniq.length === 0) return map;

  // projection = only fetch id + payUrl
  const rows = await col
    .find({ payUrl: { $in: uniq } } as any, {
      projection: { id: 1, payUrl: 1 },
    })
    .toArray();

  for (const r of rows as any[]) {
    const pu = String(r?.payUrl || "").trim();
    const id = String(r?.id || "").trim();
    if (!pu || !id) continue;
    if (!map.has(pu)) map.set(pu, []);
    map.get(pu)!.push(id);
  }
  return map;
}

// ✅ NEW: bulk update (single DB roundtrip per chunk)
async function mongoBulkUpdateTx(
  patches: Array<{ id: string; patch: Partial<Tx> }>
) {
  await ensureMongoIndexes();
  await maybeMigrateLocalJsonToMongo();
  const db = await getMongoDb();
  const col = db.collection<Tx>(TX_COL);

  const ops = patches
    .filter((p) => p && p.id)
    .map((p) => ({
      updateOne: {
        filter: { id: p.id },
        update: { $set: p.patch },
        upsert: false,
      },
    }));

  const chunkSize = 500;
  for (let i = 0; i < ops.length; i += chunkSize) {
    const chunk = ops.slice(i, i + chunkSize);
    if (chunk.length) await col.bulkWrite(chunk, { ordered: false });
  }

  return ops.length;
}

// ---------- Public API (async) ----------
export function newId() {
  return crypto.randomBytes(12).toString("hex");
}

export async function addTx(tx: Tx) {
  if (!mongoEnabled()) {
    const s = readStore();
    s.tx.unshift(tx);
    writeStore(s);
    return;
  }
  await mongoAddTx(tx);
}

export async function updateTx(id: string, patch: Partial<Tx>) {
  if (!mongoEnabled()) {
    const s = readStore();
    const idx = s.tx.findIndex((t) => t.id === id);
    if (idx === -1) return;
    s.tx[idx] = { ...s.tx[idx], ...patch };
    writeStore(s);
    return;
  }
  await mongoUpdateTx(id, patch);
}

export async function listTx(opts: {
  startDate?: string;
  endDate?: string;
  onlySuccessful?: boolean;
  successStatuses: number[];
}) {
  if (!mongoEnabled()) {
    const s = readStore();
    let items = s.tx.slice();

    if (opts.startDate) {
      const sd = new Date(opts.startDate + "T00:00:00Z").getTime();
      items = items.filter((t) => new Date(t.createdAt).getTime() >= sd);
    }
    if (opts.endDate) {
      const ed = new Date(opts.endDate + "T23:59:59Z").getTime();
      items = items.filter((t) => new Date(t.createdAt).getTime() <= ed);
    }

    if (opts.onlySuccessful) {
      items = items.filter(
        (t) =>
          t.status != null && opts.successStatuses.includes(Number(t.status))
      );
    }

    return items;
  }

  return await mongoListTx(opts);
}

// ✅ NEW EXPORT: fast mapping payUrl -> [ids]
export async function mapTxIdsByPayUrls(payUrls: string[]) {
  if (!mongoEnabled()) {
    const s = readStore();
    const want = new Set(
      payUrls.map((x) => String(x || "").trim()).filter(Boolean)
    );
    const map = new Map<string, string[]>();
    if (want.size === 0) return map;

    for (const t of s.tx) {
      const pu = String((t as any)?.payUrl || "").trim();
      if (!pu || !want.has(pu)) continue;
      if (!map.has(pu)) map.set(pu, []);
      map.get(pu)!.push(String((t as any).id));
    }
    return map;
  }

  return await mongoMapIdsByPayUrls(payUrls);
}

// ✅ NEW EXPORT: bulk update many tx patches fast
export async function bulkUpdateTx(
  patches: Array<{ id: string; patch: Partial<Tx> }>
) {
  if (!mongoEnabled()) {
    if (!patches.length) return 0;
    const s = readStore();
    const byId = new Map(s.tx.map((t) => [t.id, t]));
    let changed = 0;

    for (const p of patches) {
      const cur = byId.get(p.id);
      if (!cur) continue;
      Object.assign(cur, p.patch);
      changed++;
    }

    // keep same file behavior (single write)
    writeStore(s);
    return changed;
  }

  return await mongoBulkUpdateTx(patches);
}
