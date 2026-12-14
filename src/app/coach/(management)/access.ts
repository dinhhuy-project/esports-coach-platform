import { resourceOwner } from "@/modules/auth/authorization";
import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { ApiError } from "@/lib/api";
import { cookieName, currentCoach } from "@/modules/auth/session";

export const pageCoach = cache(async () => {
  const coach = await currentCoach((await cookies()).get(cookieName)?.value);
  if (!coach) redirect("/coach");
  return coach;
});

export async function ownedPage<T>(id: string, read: (ownerId: string, id: string) => Promise<T>, kind: Parameters<typeof resourceOwner>[1] = "preparation") {
  const coach = await pageCoach();
  if (!z.uuid().safeParse(id).success) notFound();
  try {
    return await read(await resourceOwner(coach, kind, id, "read"), id);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  }
}
