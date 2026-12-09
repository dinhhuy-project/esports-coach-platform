import { draftDemoChampions, fearlessDemoChampions } from "@/config/demo-champions";
import type { z } from "zod";
import type { catalogSchema } from "./standard";

type Catalog = z.infer<typeof catalogSchema>;
export function selectDraftCatalog(rows: Catalog, source: "DEMO" | "RIOT", fearless = false): Catalog {
  if (source === "DEMO") {
    const ids = new Set<number>((fearless ? fearlessDemoChampions : draftDemoChampions).map(([id]) => id));
    return rows.filter((c) => ids.has(c.id));
  }
  const versions = rows.map((c) => c.catalogVersion).filter((v) => /^\d{1,3}\.\d{1,3}\.\d{1,8}$/.test(v));
  const latest = versions.sort((a, b) => b.localeCompare(a, "en", { numeric: true }))[0];
  return rows.filter((c) => c.catalogVersion === latest);
}
