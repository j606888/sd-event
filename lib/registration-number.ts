/**
 * 報名編號（#12）與邀請名單編號（G1）的網址與搜尋規則。純函式，前後端共用。
 */

/** 網址 /events/19/12 或 /events/19/g1 指到的人 */
export type EntryRef = { kind: "registration" | "guest"; number: number };

const MAX_NUMBER = 1_000_000;

export function parseEntryRef(segment: string | null | undefined): EntryRef | null {
  const match = /^(g?)([1-9]\d*)$/i.exec(segment ?? "");
  if (!match) return null;
  const number = Number(match[2]);
  if (number > MAX_NUMBER) return null;
  return { kind: match[1] ? "guest" : "registration", number };
}

/** 從 /events/19/12 這種路徑取出編號；/events/19、/events/19/scan 都是 null */
export function entryRefFromPath(pathname: string): EntryRef | null {
  const match = /^\/events\/\d+\/([^/]+)\/?$/.exec(pathname);
  return match ? parseEntryRef(match[1]) : null;
}

export function entryPath(eventId: string | number, ref: EntryRef | null): string {
  if (!ref) return `/events/${eventId}`;
  return `/events/${eventId}/${ref.kind === "guest" ? "g" : ""}${ref.number}`;
}

/** 畫面上的寫法：#12、G1 */
export function entryLabel(ref: EntryRef): string {
  return `${ref.kind === "guest" ? "G" : "#"}${ref.number}`;
}

/**
 * 搜尋字是不是在找編號。「#12」一定是（exact）；只有「12」可能是編號也可能是電話的一段；
 * 超過 4 位數當成電話。
 */
export function parseNumberSearch(search: string): { number: number; exact: boolean } | null {
  const match = /^([#＃]?)\s*([1-9]\d{0,3})$/.exec(search.trim());
  return match ? { number: Number(match[2]), exact: match[1] !== "" } : null;
}

type SearchableGuest = { number: number; name: string; studio: string | null; note: string | null };

/** 邀請名單筆數少，直接在前端比對：姓名、教室、身分，或編號（G1、1） */
export function guestMatchesSearch(guest: SearchableGuest, search: string): boolean {
  const q = search.trim().toLowerCase();
  if (!q) return true;
  const ref = parseEntryRef(q);
  if (ref && ref.number === guest.number) return true;
  return [guest.name, guest.studio, guest.note].some((v) => v?.toLowerCase().includes(q));
}
