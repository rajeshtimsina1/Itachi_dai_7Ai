import { MongoClient, Db } from "mongodb";
import { getEnv, mustGetEnv } from "./env";

declare global {
  // eslint-disable-next-line no-var
  var __mongoClientPromise: Promise<MongoClient> | undefined;
}

export async function getMongoClient(): Promise<MongoClient> {
  const uri = mustGetEnv("MONGODB_URI");
  const opts = {} as any;

  if (!global.__mongoClientPromise) {
    const client = new MongoClient(uri, opts);
    global.__mongoClientPromise = client.connect();
  }
  return global.__mongoClientPromise;
}

export async function getMongoDb(): Promise<Db> {
  const client = await getMongoClient();
  const dbName = getEnv("MONGODB_DB", "");
  return client.db(dbName || undefined);
}
