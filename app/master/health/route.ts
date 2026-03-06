import { NextResponse } from "next/server";
import { MongoClient } from "mongodb";

export async function GET() {
  const uri = (process.env.MONGODB_URI || "").trim();
  if (!uri) {
    return NextResponse.json(
      { ok: false, mongo: false, error: "MONGODB_URI missing" },
      { status: 500 }
    );
  }

  const dbName = (process.env.MONGODB_DB || "7aipay").trim();

  const client = new MongoClient(uri, {
    // optional: helps in some environments
    serverSelectionTimeoutMS: 5000,
  });

  try {
    await client.connect();
    await client.db(dbName).command({ ping: 1 });
    return NextResponse.json({ ok: true, mongo: true, db: dbName });
  } catch (e: any) {
    return NextResponse.json(
      { ok: false, mongo: false, error: e?.message || "mongo connect failed" },
      { status: 500 }
    );
  } finally {
    try {
      await client.close();
    } catch {}
  }
}
