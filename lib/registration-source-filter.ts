import { inArray, notInArray, type SQL } from "drizzle-orm";
import { eventRegistrations } from "@/db/schema";
import { OFFLINE_SOURCES } from "@/lib/registration-list-filters";

/** `source` query param 的 where 條件（列表 API 與 CSV 匯出共用）；不認得的值視為未篩選。 */
export function registrationMatchesSource(raw: string | null): SQL | undefined {
  if (raw === "offline") return inArray(eventRegistrations.source, OFFLINE_SOURCES);
  if (raw === "online") return notInArray(eventRegistrations.source, OFFLINE_SOURCES);
  return undefined;
}
