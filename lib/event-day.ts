import { taipeiDateInput } from "@/lib/format-event-date";

/**
 * 現在是不是「活動當天」：從活動開始那天的台北 00:00 起，到活動結束為止。
 * 這段時間打開活動頁多半是在門口，預設落在「驗票入場」。
 */
export function isEventDay(startAt: string, endAt: string, now: Date = new Date()): boolean {
  const start = new Date(startAt);
  const end = new Date(endAt);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return false;
  const doorsFrom = new Date(`${taipeiDateInput(start.toISOString())}T00:00:00+08:00`);
  return now >= doorsFrom && now <= end;
}
