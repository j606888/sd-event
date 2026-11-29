import type { Locale } from "@/lib/locale";

const WEEKDAY = ["日", "一", "二", "三", "四", "五", "六"];
const WEEKDAY_EN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTH_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const TZ = "Asia/Taipei";

/** Get date parts (year, month, day, weekday 0-6) in Asia/Taipei */
function getDatePartsInTz(d: Date): {
  year: number;
  month: number;
  day: number;
  weekday: number;
} {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ,
    year: "numeric",
    month: "numeric",
    day: "numeric",
    weekday: "short",
  }).formatToParts(d);
  const get = (type: string) =>
    Number(parts.find((p) => p.type === type)?.value ?? 0);
  const weekdayStr = parts.find((p) => p.type === "weekday")?.value ?? "Sun";
  const weekdayMap: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
  };
  return {
    year: get("year"),
    month: get("month"),
    day: get("day"),
    weekday: weekdayMap[weekdayStr] ?? 0,
  };
}

type DateParts = ReturnType<typeof getDatePartsInTz>;

// 英文月份、星期用固定陣列而非 Intl：server 與瀏覽器的 ICU 資料不一定相同，會造成 hydration 不一致
/** 英文的「Fri, Apr 3」 */
const fmtDayEn = (p: DateParts) => `${WEEKDAY_EN[p.weekday]}, ${MONTH_EN[p.month - 1]} ${p.day}`;

const pad2 = (n: number) => String(n).padStart(2, "0");

/** Get time parts (hour 0-23, minute) in Asia/Taipei */
function getTimePartsInTz(d: Date): { hour: number; minute: number } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ,
    hour: "numeric",
    minute: "2-digit",
    // h23 而非 hour12:false：後者在部分引擎會把午夜輸出成 "24"
    hourCycle: "h23",
  }).formatToParts(d);
  const get = (type: string) =>
    Number(parts.find((p) => p.type === type)?.value ?? 0);
  return { hour: get("hour"), minute: get("minute") };
}

/**
 * 格式化日期部分 (第一列)，使用 Asia/Taipei 時區
 * 同一天: 4月3日 (五)｜Fri, Apr 3
 * 跨天: 4/03 (五) ~ 4/05 (日)｜Fri, Apr 3 – Sun, Apr 5
 */
export function getEventDateLabel(startAt: string, endAt: string, locale: Locale = "zh-TW"): string {
  const start = new Date(startAt);
  const end = new Date(endAt);
  const s = getDatePartsInTz(start);
  const e = getDatePartsInTz(end);

  const isSameDay =
    s.year === e.year && s.month === e.month && s.day === e.day;

  const fmtFull = (p: ReturnType<typeof getDatePartsInTz>) =>
    `${p.month}月${p.day}日 (${WEEKDAY[p.weekday]})`;
  const fmtShort = (p: ReturnType<typeof getDatePartsInTz>) =>
    `${p.month}/${String(p.day).padStart(2, "0")} (${WEEKDAY[p.weekday]})`;

  if (locale === "en") {
    return isSameDay ? fmtDayEn(s) : `${fmtDayEn(s)} – ${fmtDayEn(e)}`;
  }
  if (isSameDay) {
    return fmtFull(s);
  }
  return `${fmtShort(s)} ~ ${fmtShort(e)}`;
}

/**
 * 格式化時間部分 (第二列)，使用 Asia/Taipei 時區
 * 顯示格式: 16:00 ~ 21:30
 */
export function getEventTimeRange(startAt: string, endAt: string): string {
  const start = new Date(startAt);
  const end = new Date(endAt);
  const fmt = (d: Date) => {
    const { hour, minute } = getTimePartsInTz(d);
    return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
  };
  return `${fmt(start)} ~ ${fmt(end)}`;
}

/**
 * 活動時間的兩行顯示（Asia/Taipei）。
 * 同一天：["4月3日 (五)", "16:00 ~ 21:30"]
 * 跨日：["11/29 (日) 14:00 ~", "11/30 (一) 23:00"]
 * 跨日時不能寫成「11/29 ~ 11/30」加「14:00 ~ 23:00」，那會被讀成每天都是 14:00 到 23:00。
 */
export function getEventPeriodLines(
  startAt: string,
  endAt: string,
  locale: Locale = "zh-TW"
): [string, string] {
  const s = getDatePartsInTz(new Date(startAt));
  const e = getDatePartsInTz(new Date(endAt));
  if (s.year === e.year && s.month === e.month && s.day === e.day) {
    return [getEventDateLabel(startAt, endAt, locale), getEventTimeRange(startAt, endAt)];
  }
  const day = (p: DateParts) =>
    locale === "en" ? fmtDayEn(p) : `${p.month}/${pad2(p.day)} (${WEEKDAY[p.weekday]})`;
  const sep = locale === "en" ? ", " : " ";
  return [
    `${day(s)}${sep}${formatClockTime(startAt)} ${locale === "en" ? "–" : "~"}`,
    `${day(e)}${sep}${formatClockTime(endAt)}`,
  ];
}

/**
 * Format a single ISO timestamp (e.g. createdAt) in Asia/Taipei timezone.
 * Output: 2024年01月03日 15:45｜Jan 3, 2024 15:45
 */
export function formatTimestamp(isoString: string, locale: Locale = "zh-TW"): string {
  const date = new Date(isoString);
  const { year, month, day } = getDatePartsInTz(date);
  const { hour, minute } = getTimePartsInTz(date);
  if (locale === "en") {
    return `${MONTH_EN[month - 1]} ${day}, ${year} ${pad2(hour)}:${pad2(minute)}`;
  }
  return `${year}年${String(month).padStart(2, "0")}月${String(day).padStart(2, "0")}日 ${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

/** 只有日期（Asia/Taipei）：2026/10/29｜Oct 29, 2026。用於「建立於…」這類不需要時間的地方。 */
export function formatDate(isoString: string, locale: Locale = "zh-TW"): string {
  const { year, month, day } = getDatePartsInTz(new Date(isoString));
  if (locale === "en") return `${MONTH_EN[month - 1]} ${day}, ${year}`;
  return `${year}/${month}/${day}`;
}

/** 票價時段截止日（Asia/Taipei），用於「早鳥價至 7/31 止」等提示：7/31｜Jul 31 */
export function formatTierDeadline(iso: string, locale: Locale = "zh-TW"): string {
  const p = getDatePartsInTz(new Date(iso));
  if (locale === "en") return `${MONTH_EN[p.month - 1]} ${p.day}`;
  return `${p.month}/${p.day}`;
}

/** 4月3日 (五) 16:00 ~ 21:30｜Fri, Apr 3, 16:00 – 21:30；跨日時兩端都帶日期 */
export function formatEventDateShort(startAt: string, endAt: string, locale: Locale = "zh-TW"): string {
  const start = new Date(startAt);
  const end = new Date(endAt);
  const fmt = (d: Date) => {
    const p = getDatePartsInTz(d);
    return `${p.month}月${p.day}日 (${WEEKDAY[p.weekday]})`;
  };
  const timeFmt = (d: Date) => {
    const { hour, minute } = getTimePartsInTz(d);
    return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
  };
  // 跨日活動須帶出結束日期，避免摘要看起來只有一天
  const s = getDatePartsInTz(start);
  const e = getDatePartsInTz(end);
  const isSameDay = s.year === e.year && s.month === e.month && s.day === e.day;
  if (locale === "en") {
    return isSameDay
      ? `${fmtDayEn(s)}, ${timeFmt(start)} – ${timeFmt(end)}`
      : `${fmtDayEn(s)}, ${timeFmt(start)} – ${fmtDayEn(e)}, ${timeFmt(end)}`;
  }
  if (isSameDay) {
    return `${fmt(start)} ${timeFmt(start)} ~ ${timeFmt(end)}`;
  }
  return `${fmt(start)} ${timeFmt(start)} ~ ${fmt(end)} ${timeFmt(end)}`;
}

/**
 * 台北固定偏移。台灣自 1979 年起不再實施日光節約時間，
 * 全年恆為 UTC+8，因此可以安全地用常數字串當作 ISO 後綴。
 */
export const TAIPEI_OFFSET = "+08:00";

/** ISO 時間 → date input 的 "YYYY-MM-DD"（Asia/Taipei） */
export function taipeiDateInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const { year, month, day } = getDatePartsInTz(d);
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** ISO 時間 → datetime-local input 的 "YYYY-MM-DDTHH:mm"（Asia/Taipei） */
export function taipeiDateTimeLocal(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const { year, month, day } = getDatePartsInTz(d);
  const { hour, minute } = getTimePartsInTz(d);
  return (
    `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}` +
    `T${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`
  );
}

/**
 * datetime-local input 的 "YYYY-MM-DDTHH:mm" → ISO instant，
 * 一律以台北時間解讀，不受執行環境時區影響。無效輸入回傳 null。
 */
export function fromTaipeiDateTimeLocal(value: string | null | undefined): string | null {
  if (!value || !value.trim()) return null;
  const d = new Date(`${value.trim()}:00${TAIPEI_OFFSET}`);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/**
 * 列表用的短時間格式（Asia/Taipei）：07/12 21:04｜Jul 12 21:04
 * 同一場活動的報名多半集中在幾週內，年份反而是雜訊，故省略。
 */
export function formatShortTimestamp(isoString: string, locale: Locale = "zh-TW"): string {
  const date = new Date(isoString);
  const { month, day } = getDatePartsInTz(date);
  const { hour, minute } = getTimePartsInTz(date);
  if (locale === "en") return `${MONTH_EN[month - 1]} ${day} ${pad2(hour)}:${pad2(minute)}`;
  return (
    `${String(month).padStart(2, "0")}/${String(day).padStart(2, "0")} ` +
    `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`
  );
}

/** 只有時分（Asia/Taipei）：21:04。用於「已入場 21:04」這種當天情境。 */
export function formatClockTime(isoString: string): string {
  const { hour, minute } = getTimePartsInTz(new Date(isoString));
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

/** ISO 時間 → time input 的 "HH:mm"（Asia/Taipei） */
export function taipeiTimeInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const { hour, minute } = getTimePartsInTz(d);
  return `${pad2(hour)}:${pad2(minute)}`;
}

/** 票券上課日（Asia/Taipei）：11/29（日）｜Sun, Nov 29 */
export function formatSessionDay(iso: string, locale: Locale = "zh-TW"): string {
  const p = getDatePartsInTz(new Date(iso));
  if (locale === "en") return fmtDayEn(p);
  return `${p.month}/${p.day}（${WEEKDAY[p.weekday]}）`;
}

/** 票券上課時段（Asia/Taipei）：14:00–15:30 */
export function formatSessionTimeRange(startAt: string, endAt: string): string {
  return `${formatClockTime(startAt)}–${formatClockTime(endAt)}`;
}
