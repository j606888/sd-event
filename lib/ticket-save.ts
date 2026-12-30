/**
 * 票券編輯畫面「儲存」時送出的整份票券設定，與伺服器端的檢查（純函式）。
 *
 * 整份一起送、一起生效：報名者不會看到改到一半的票券。時段與區塊用「在陣列裡的位置」互相參照，
 * 所以還沒有 id 的新時段、新區塊也能直接引用。寫入資料庫在 lib/ticket-save-sync.ts。
 */
import { MAX_MIN_FLAGGED, normalizeFlagLabel, parseMinFlagged } from "./attendee-flag";
import { normalizeCouponCode, validateCouponFields } from "./coupon";
import { parseItemScheduleInput } from "./item-schedule";

/** 套票人數上限；超過這個數字的「套票」應該拆成一般票處理 */
export const MAX_SEAT_COUNT = 10;

export type TicketSave = {
  tiers: { id: number | null; name: string; endsAt: string | null }[];
  groups: {
    id: number | null;
    title: string;
    selectionMode: "single" | "multiple";
    required: boolean;
    comboPricing: boolean;
    combos: {
      count: number;
      title: string | null;
      amount: number;
      giftItemId: number | null;
      prices: { tier: number; amount: number }[];
    }[];
  }[];
  items: {
    id: number | null;
    name: string;
    amount: number;
    group: number | null;
    seatCount: number;
    description: string | null;
    minFlagged: number;
    hidden: boolean;
    startAt: Date | null;
    endAt: Date | null;
    locationId: number | null;
    prices: { tier: number; amount: number; available: boolean }[];
  }[];
  /** 不能一起買的區塊（位置，a < b） */
  exclusions: [number, number][];
  coupons: {
    id: number | null;
    code: string;
    discountType: "fixed" | "percent";
    value: number;
    usageLimit: number | null;
  }[];
  autoCalcAmount: boolean;
  attendeeFlagLabel: string | null;
};

/** key 接在 eventApiErrors. 後面 */
export type TicketSaveError = { key: string; values?: Record<string, string | number> };

type Raw = Record<string, unknown>;

const list = (raw: unknown): Raw[] =>
  Array.isArray(raw) ? raw.map((r) => (r && typeof r === "object" ? (r as Raw) : {})) : [];
const text = (raw: unknown) => (typeof raw === "string" ? raw.trim() : "");
const idOf = (raw: unknown) => (typeof raw === "number" && Number.isInteger(raw) ? raw : null);
const money = (raw: unknown) => (typeof raw === "number" && Number.isInteger(raw) && raw >= 0 ? raw : null);
const indexIn = (raw: unknown, length: number) =>
  typeof raw === "number" && Number.isInteger(raw) && raw >= 0 && raw < length ? raw : null;

/** 檢查送來的整份設定；第一個不能存的地方就回報，文字會寫出是哪一張票、哪一段 */
export function parseTicketSave(
  body: Raw,
  allowedLocationIds: Set<number>
): { value: TicketSave } | { error: TicketSaveError } {
  const fail = (key: string, values?: TicketSaveError["values"]) => ({ error: { key, values } });

  // 少了任何一塊都不能當成「清空」，不然一個壞掉的請求就會把票刪光
  for (const field of ["tiers", "groups", "items", "exclusions", "coupons"]) {
    if (!Array.isArray(body[field])) return fail("ticketSave.invalid");
  }

  const tiers: TicketSave["tiers"] = [];
  const rawTiers = list(body.tiers);
  for (const [i, raw] of rawTiers.entries()) {
    const name = text(raw.name);
    if (!name) return fail("ticketSave.tierNameRequired", { n: i + 1 });
    const endsAt = text(raw.endsAt) || null;
    if (endsAt && !/^\d{4}-\d{2}-\d{2}$/.test(endsAt)) return fail("ticketSave.invalid");
    if (!endsAt && i < rawTiers.length - 1) return fail("ticketSave.tierDeadlineRequired", { tier: name });
    const prev = tiers.at(-1);
    if (endsAt && prev?.endsAt && endsAt <= prev.endsAt) {
      return fail("ticketSave.tierDeadlineOrder", { tier: name, prev: prev.name });
    }
    tiers.push({ id: idOf(raw.id), name, endsAt });
  }

  const groups: TicketSave["groups"] = [];
  for (const [i, raw] of list(body.groups).entries()) {
    const title = text(raw.title);
    if (!title) return fail("ticketSave.groupNameRequired", { n: i + 1 });
    const selectionMode = raw.selectionMode === "multiple" ? "multiple" : "single";
    const comboPricing = selectionMode === "multiple" && raw.comboPricing === true;
    const combos: TicketSave["groups"][number]["combos"] = [];
    if (comboPricing) {
      for (const c of list(raw.combos)) {
        const count = Number(c.count);
        const prices = list(c.prices).flatMap((p) => {
          const tier = indexIn(p.tier, tiers.length);
          const amount = money(p.amount);
          return tier != null && amount != null ? [{ tier, amount }] : [];
        });
        const amount = tiers.length > 0 ? prices.find((p) => p.tier === tiers.length - 1)?.amount : money(c.amount);
        if (amount == null || prices.length < tiers.length) {
          return fail("ticketSave.comboPriceRequired", { group: title, count });
        }
        combos.push({ count, title: text(c.title) || null, amount, giftItemId: idOf(c.giftItemId), prices });
      }
    }
    groups.push({
      id: idOf(raw.id),
      title,
      selectionMode,
      required: raw.required !== false,
      comboPricing,
      combos,
    });
  }

  const items: TicketSave["items"] = [];
  for (const raw of list(body.items)) {
    const name = text(raw.name);
    if (!name) return fail("ticketSave.itemNameRequired");
    const group = indexIn(raw.group, groups.length);
    const hidden = raw.hidden === true;
    const prices = list(raw.prices).flatMap((p) => {
      const tier = indexIn(p.tier, tiers.length);
      const available = p.available !== false;
      const amount = available ? money(p.amount) : 0;
      return tier != null && amount != null ? [{ tier, amount, available }] : [];
    });
    // 停售的票、依組合價計價的票不用逐段填價格
    const needsPrice = !hidden && !(group != null && groups[group].comboPricing);
    if (needsPrice) {
      const missing = tiers.findIndex((_, i) => !prices.some((p) => p.tier === i));
      if (missing >= 0) {
        return fail("ticketSave.itemPriceRequired", { item: name, tier: tiers[missing].name });
      }
      if (tiers.length > 0 && prices.every((p) => !p.available)) {
        return fail("ticketSave.itemNotOnSale", { item: name });
      }
      if (tiers.length === 0 && money(raw.amount) == null) {
        return fail("ticketSave.itemAmountRequired", { item: name });
      }
    }
    // 有時段時基準價 = 最後一個有販售的時段（規則見 docs/ticketing-architecture.md）
    const lastOnSale = [...prices].sort((a, b) => a.tier - b.tier).findLast((p) => p.available);
    const seatCount = Number(raw.seatCount ?? 1);
    if (!Number.isInteger(seatCount) || seatCount < 1 || seatCount > MAX_SEAT_COUNT) {
      return fail("purchaseItems.seatCountInvalid", { max: MAX_SEAT_COUNT });
    }
    const minFlagged = parseMinFlagged(raw.minFlagged ?? 0);
    if (minFlagged == null) return fail("purchaseItems.minFlaggedInvalid", { max: MAX_MIN_FLAGGED });
    const schedule = parseItemScheduleInput(
      { startAt: raw.startAt, endAt: raw.endAt, locationId: raw.locationId },
      allowedLocationIds
    );
    if ("error" in schedule) return fail(`purchaseItems.${schedule.error}`);
    items.push({
      id: idOf(raw.id),
      name,
      amount: lastOnSale?.amount ?? money(raw.amount) ?? 0,
      group,
      seatCount,
      description: text(raw.description) || null,
      minFlagged,
      hidden,
      startAt: schedule.value.startAt ?? null,
      endAt: schedule.value.endAt ?? null,
      locationId: schedule.value.locationId ?? null,
      prices,
    });
  }

  const pairs = new Set<string>();
  for (const pair of body.exclusions as unknown[]) {
    if (!Array.isArray(pair)) continue;
    const a = indexIn(pair[0], groups.length);
    const b = indexIn(pair[1], groups.length);
    if (a == null || b == null || a === b) continue;
    pairs.add(`${Math.min(a, b)}|${Math.max(a, b)}`);
  }

  const coupons: TicketSave["coupons"] = [];
  for (const raw of list(body.coupons)) {
    const code = normalizeCouponCode(text(raw.code));
    if (!code) return fail("coupons.codeEmpty");
    if (code.length > 50) return fail("coupons.codeTooLong");
    if (coupons.some((c) => c.code === code)) return fail("coupons.duplicate");
    const usageLimit = raw.usageLimit ?? null;
    const fieldError = validateCouponFields(raw.discountType, raw.value, usageLimit);
    if (fieldError) return fail(`coupons.fields.${fieldError}`);
    coupons.push({
      id: idOf(raw.id),
      code,
      discountType: raw.discountType as "fixed" | "percent",
      value: raw.value as number,
      usageLimit: usageLimit as number | null,
    });
  }

  return {
    value: {
      tiers,
      groups,
      items,
      exclusions: [...pairs].map((p) => p.split("|").map(Number) as [number, number]),
      coupons,
      autoCalcAmount: body.autoCalcAmount !== false,
      attendeeFlagLabel: typeof body.attendeeFlagLabel === "string" ? normalizeFlagLabel(body.attendeeFlagLabel) : null,
    },
  };
}
