import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

const state = globalThis as typeof globalThis & { esportsDb?: PrismaClient };

export function getDb() {
  if (!state.esportsDb) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) throw new Error("DATABASE_URL is required.");

    const adapter = new PrismaPg({
      connectionString,
      connectionTimeoutMillis: 3000,
      statement_timeout: 3000,
    });
    state.esportsDb = new PrismaClient({ adapter });
  }

  return state.esportsDb;
}
