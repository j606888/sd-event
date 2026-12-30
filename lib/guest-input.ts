export type GuestInput = { name: string; studio: string | null; note: string | null };

const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");

/** 整理邀請名單的輸入；沒有名字回傳 null，教室與身分可以不填 */
export function parseGuestInput(body: Record<string, unknown>): GuestInput | null {
  const name = text(body.name);
  if (!name) return null;
  return { name, studio: text(body.studio) || null, note: text(body.note) || null };
}
