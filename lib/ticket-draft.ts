/**
 * 票券編輯畫面的草稿：型別、轉成要儲存的內容，以及不碰畫面的小計算（純函式，方便單元測試）。
 *
 * 已存檔的時段／區塊用 id 指涉，還沒存檔的用在陣列裡的位置（draft index）。
 */
import { remapPricesAfterTierRemoval, shiftPricesAfterTierInsert } from "./ticket-draft-prices";

/** 項目於某時段的價格 */
export type ItemTierPriceDraft = {
  tierId?: number;
  tierDraftIndex?: number;
  amount: number;
  /** false = 此時段不販售（如早鳥限定票）；未定義 = 販售 */
  available?: boolean;
};

export type PurchaseItemDraft = {
  id?: number;
  name: string;
  /** 沒有分時段時的價格；null = 還沒填 */
  amount: number | null;
  /** 不在公開報名表顯示 */
  hidden?: boolean;
  /** 各時段價；還沒填的時段沒有這一筆 */
  prices?: ItemTierPriceDraft[];
  /** 已綁定的未隱藏報名數；0 或未定義＝可刪除 */
  soldCount?: number;
  /** 賣出幾張（一般票一人一張、套票一組一張），不含已退款 */
  soldTickets?: number;
  /** 所屬票種群組（已儲存群組）；null = 未分組 */
  groupId?: number | null;
  /** 所屬的新群組（還沒有 id）在 groups 裡的位置 */
  groupDraftIndex?: number;
  /** 一張票含幾位參加者；>1 為套票（如雙人票）。未定義 = 1 */
  seatCount?: number;
  /** 票券說明（選填），顯示於報名表票券名稱下方 */
  description?: string | null;
  /** 選了此票的報名至少要有幾位參加者勾選活動的勾選項目；未定義 = 0 */
  minFlagged?: number;
  /** 上課時間（ISO）；兩者同時有值或同時為 null，null = 沿用活動時間 */
  startAt?: string | null;
  endAt?: string | null;
  /** 場地（團隊場地清單）；null = 沿用活動場地 */
  locationId?: number | null;
};

export type ComboTierPriceDraft = { tierId?: number; tierDraftIndex?: number; amount: number };

/** 組合價的一列（「選 count 項 = 多少錢」）；還沒填的時段沒有 prices 那一筆 */
export type GroupComboDraft = {
  count: number;
  title: string | null;
  /** 沒有分時段時的總價；null = 還沒填 */
  amount: number | null;
  giftItemId: number | null;
  prices: ComboTierPriceDraft[];
};

/** 票種群組草稿 */
export type PurchaseItemGroupDraft = {
  id?: number;
  title: string;
  selectionMode: "single" | "multiple";
  required: boolean;
  /** 組合價（僅可複選區塊） */
  comboPricing?: boolean;
  combos?: GroupComboDraft[];
};

/** 票價時段草稿；endsAt 為 "YYYY-MM-DD"（空 = fallback 段，永不過期） */
export type PriceTierDraft = { id?: number; name: string; endsAt: string };

/** 折扣碼草稿；value / usageLimit 以字串存放對應 input（usageLimit 空 = 不限） */
export type CouponDraft = {
  id?: number;
  code: string;
  discountType: "fixed" | "percent";
  value: string;
  usageLimit: string;
  usedCount?: number;
};

/** 一整份票券設定 */
export type TicketDrafts = {
  priceTiers: PriceTierDraft[];
  groups: PurchaseItemGroupDraft[];
  purchaseItems: PurchaseItemDraft[];
  /** 不能一起買的區塊，成對的 groupKeyOf */
  groupExclusions: [string, string][];
  coupons: CouponDraft[];
  /** false = 讓報名者自行填寫金額 */
  autoCalcAmount: boolean;
  /** 參加者勾選項目名稱（如「參加伸展台比賽」）；空字串 = 不使用 */
  attendeeFlagLabel: string;
};

export const EMPTY_TICKET_DRAFTS: TicketDrafts = {
  priceTiers: [],
  groups: [],
  purchaseItems: [],
  groupExclusions: [],
  coupons: [],
  autoCalcAmount: true,
  attendeeFlagLabel: "",
};

export const groupKeyOf = (group: { id?: number }, index: number) =>
  group.id != null ? `id-${group.id}` : `draft-${index}`;

export const itemGroupKey = (item: { groupId?: number | null; groupDraftIndex?: number }) => {
  if (item.groupId != null) return `id-${item.groupId}`;
  if (item.groupDraftIndex != null) return `draft-${item.groupDraftIndex}`;
  return null;
};

/** 把區塊 key 轉回項目上的欄位 */
export const groupRefOf = (key: string): { groupId: number | null; groupDraftIndex?: number } =>
  key.startsWith("id-")
    ? { groupId: Number(key.slice(3)) }
    : key.startsWith("draft-")
      ? { groupId: null, groupDraftIndex: Number(key.slice(6)) }
      : { groupId: null };

/** 某時段的價格（時段已存檔看 tierId，草稿看位置） */
export function priceAt<P extends { tierId?: number; tierDraftIndex?: number }>(
  prices: P[] | undefined,
  tiers: { id?: number }[],
  tierIndex: number
): P | undefined {
  const id = tiers[tierIndex]?.id;
  return (prices ?? []).find((p) => (id != null ? p.tierId === id : p.tierDraftIndex === tierIndex));
}

export const tierRefOf = (tiers: { id?: number }[], tierIndex: number) => {
  const id = tiers[tierIndex]?.id;
  return id != null ? { tierId: id } : { tierDraftIndex: tierIndex };
};

/** 改掉某一段的價格；null = 清空 */
export function withPriceAt<P extends { tierId?: number; tierDraftIndex?: number }>(
  prices: P[] | undefined,
  tiers: { id?: number }[],
  tierIndex: number,
  next: P | null
): P[] {
  const current = priceAt(prices, tiers, tierIndex);
  const rest = (prices ?? []).filter((p) => p !== current);
  return next ? [...rest, next] : rest;
}

/** 分時段時的基準價 = 最後一個有販售的時段 */
export function baseAmount(item: PurchaseItemDraft, tiers: { id?: number }[]): number | null {
  for (let i = tiers.length - 1; i >= 0; i--) {
    const price = priceAt(item.prices, tiers, i);
    if (price && price.available !== false) return price.amount;
  }
  return item.amount;
}

type TierChange = "insert" | "remove";

/** 增刪時段後，票券價格和組合價都要跟著重新對應 */
function remapTierPrices(drafts: TicketDrafts, index: number, change: TierChange, removedId?: number): TicketDrafts {
  const remap = <P extends { tierId?: number; tierDraftIndex?: number }>(prices: P[] | undefined) =>
    change === "insert"
      ? shiftPricesAfterTierInsert(prices ?? [], index)
      : remapPricesAfterTierRemoval(prices ?? [], index, removedId);
  return {
    ...drafts,
    purchaseItems: drafts.purchaseItems.map((item) => ({ ...item, prices: remap(item.prices) })),
    groups: drafts.groups.map((g) => ({
      ...g,
      combos: g.combos?.map((c) => ({ ...c, prices: remap(c.prices) })),
    })),
  };
}

/** 在第 index 段插入新時段。從「只有一種價格」開始分時段時，原本的價格帶進這一段 */
export function insertTier(drafts: TicketDrafts, index: number, tier: PriceTierDraft): TicketDrafts {
  const wasSinglePrice = drafts.priceTiers.length === 0;
  const next = remapTierPrices(drafts, index, "insert");
  const priceTiers = [...drafts.priceTiers.slice(0, index), tier, ...drafts.priceTiers.slice(index)];
  if (!wasSinglePrice) return { ...next, priceTiers };
  const seed = (amount: number | null) => (amount == null ? [] : [{ tierDraftIndex: index, amount }]);
  return {
    ...next,
    priceTiers,
    purchaseItems: next.purchaseItems.map((item) => ({ ...item, prices: seed(item.amount) })),
    groups: next.groups.map((g) => ({
      ...g,
      combos: g.combos?.map((c) => ({ ...c, prices: seed(c.amount) })),
    })),
  };
}

export function removeTier(drafts: TicketDrafts, index: number): TicketDrafts {
  const removed = drafts.priceTiers[index];
  if (!removed) return drafts;
  // 刪到不分時段時，留下的價格就是刪掉前的基準價
  const withBase: TicketDrafts = {
    ...drafts,
    purchaseItems: drafts.purchaseItems.map((item) => ({ ...item, amount: baseAmount(item, drafts.priceTiers) })),
    groups: drafts.groups.map((g) => ({
      ...g,
      combos: g.combos?.map((c) => ({
        ...c,
        amount: priceAt(c.prices, drafts.priceTiers, drafts.priceTiers.length - 1)?.amount ?? c.amount,
      })),
    })),
  };
  return {
    ...remapTierPrices(withBase, index, "remove", removed.id),
    priceTiers: drafts.priceTiers.filter((_, i) => i !== index),
  };
}

/** 刪掉一區：裡面的票變成未分組，相關的「不能一起買」一併移除，後面新區塊的位置往前移 */
export function removeGroupAt(drafts: TicketDrafts, index: number): TicketDrafts {
  const group = drafts.groups[index];
  if (!group) return drafts;
  const removedKey = groupKeyOf(group, index);
  const shiftKey = (key: string) => {
    const at = key.startsWith("draft-") ? Number(key.slice(6)) : -1;
    return at > index ? `draft-${at - 1}` : key;
  };
  return {
    ...drafts,
    groups: drafts.groups.filter((_, i) => i !== index),
    purchaseItems: drafts.purchaseItems.map((item) => {
      const key = itemGroupKey(item);
      if (key == null) return item;
      return { ...item, groupDraftIndex: undefined, ...groupRefOf(key === removedKey ? "" : shiftKey(key)) };
    }),
    groupExclusions: drafts.groupExclusions
      .filter((pair) => !pair.includes(removedKey))
      .map(([a, b]) => [shiftKey(a), shiftKey(b)]),
  };
}

const isBlankCoupon = (c: CouponDraft) =>
  c.id == null && !c.code.trim() && !c.value.trim() && !c.usageLimit.trim();

/** 轉成 `PUT /api/events/[eventId]/tickets` 的內容：時段與區塊一律改用位置指涉（見 lib/ticket-save.ts） */
export function buildTicketSaveBody(drafts: TicketDrafts) {
  const { priceTiers, groups } = drafts;
  const groupIndex = new Map(groups.map((g, i) => [groupKeyOf(g, i), i]));
  const at = (key: string | null) => (key == null ? null : (groupIndex.get(key) ?? null));
  const pricesOf = <P extends { tierId?: number; tierDraftIndex?: number }>(prices: P[] | undefined) =>
    priceTiers.flatMap((_, tier) => {
      const price = priceAt(prices, priceTiers, tier);
      return price ? [{ tier, price }] : [];
    });
  return {
    tiers: priceTiers.map((t) => ({ id: t.id ?? null, name: t.name, endsAt: t.endsAt || null })),
    groups: groups.map((g) => ({
      id: g.id ?? null,
      title: g.title,
      selectionMode: g.selectionMode,
      required: g.required,
      comboPricing: g.selectionMode === "multiple" && g.comboPricing === true,
      combos: (g.combos ?? []).map((c) => ({
        count: c.count,
        title: c.title,
        amount: c.amount,
        giftItemId: c.giftItemId,
        prices: pricesOf(c.prices).map(({ tier, price }) => ({ tier, amount: price.amount })),
      })),
    })),
    items: drafts.purchaseItems.map((item) => ({
      id: item.id ?? null,
      name: item.name,
      amount: item.amount,
      group: at(itemGroupKey(item)),
      seatCount: item.seatCount ?? 1,
      description: item.description ?? null,
      minFlagged: item.minFlagged ?? 0,
      hidden: item.hidden === true,
      startAt: item.startAt ?? null,
      endAt: item.endAt ?? null,
      locationId: item.locationId ?? null,
      prices: pricesOf(item.prices).map(({ tier, price }) => ({
        tier,
        amount: price.amount,
        available: price.available !== false,
      })),
    })),
    exclusions: drafts.groupExclusions.flatMap(([a, b]) => {
      const ga = at(a);
      const gb = at(b);
      return ga != null && gb != null ? [[ga, gb]] : [];
    }),
    coupons: drafts.coupons
      .filter((c) => !isBlankCoupon(c))
      .map((c) => ({
        id: c.id ?? null,
        code: c.code,
        discountType: c.discountType,
        value: Number(c.value),
        usageLimit: c.usageLimit.trim() === "" ? null : Number(c.usageLimit),
      })),
    autoCalcAmount: drafts.autoCalcAmount,
    attendeeFlagLabel: drafts.attendeeFlagLabel,
  };
}

/** 兩份設定存起來會不會一樣（判斷有沒有還沒儲存的修改） */
export const sameTickets = (a: TicketDrafts, b: TicketDrafts) =>
  a === b || JSON.stringify(buildTicketSaveBody(a)) === JSON.stringify(buildTicketSaveBody(b));
