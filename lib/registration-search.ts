import { and, desc, eq, exists, ilike, or, sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { eventAttendees, eventRegistrations } from "@/db/schema";
import { parseNumberSearch } from "@/lib/registration-number";

/**
 * 報名列表搜尋的 where 條件（列表 API 與 CSV 匯出共用）。
 * 比對聯絡人姓名 / Email / 電話，以及報名內任一參與者姓名（不分大小寫）。
 * 打「#12」只找編號 12；只打「12」時也比對編號，但電話含 12 的人一樣找得到。
 * 參與者用 exists 子查詢，多位參與者命中時報名也不會重複、分頁總數才正確。
 */
export function registrationMatchesSearch(search: string): SQL {
  const byNumber = parseNumberSearch(search);
  if (byNumber?.exact) return eq(eventRegistrations.number, byNumber.number);

  const pattern = `%${search}%`;
  return or(
    byNumber ? eq(eventRegistrations.number, byNumber.number) : undefined,
    ilike(eventRegistrations.contactName, pattern),
    ilike(eventRegistrations.contactEmail, pattern),
    ilike(eventRegistrations.contactPhone, pattern),
    exists(
      db
        .select({ one: eventAttendees.id })
        .from(eventAttendees)
        .where(
          and(
            eq(eventAttendees.registrationId, eventRegistrations.id),
            ilike(eventAttendees.name, pattern)
          )
        )
    )
  )!;
}

/** 用編號搜尋時，編號剛好是它的那一筆排最前面，不會被電話裡有同樣數字的人蓋過 */
export function registrationSearchOrder(search: string): SQL[] {
  const byNumber = parseNumberSearch(search);
  return byNumber
    ? [desc(sql`(${eventRegistrations.number} = ${byNumber.number})`)]
    : [];
}
