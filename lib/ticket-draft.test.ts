import { describe, expect, it } from "vitest";
import {
  EMPTY_TICKET_DRAFTS,
  buildTicketSaveBody,
  groupKeyOf,
  insertTier,
  itemGroupKey,
  priceAt,
  removeGroupAt,
  removeTier,
  sameTickets,
  type TicketDrafts,
} from "./ticket-draft";

const drafts: TicketDrafts = {
  ...EMPTY_TICKET_DRAFTS,
  priceTiers: [
    { id: 1, name: "早鳥", endsAt: "2027-02-28" },
    { id: 2, name: "現場", endsAt: "" },
  ],
  groups: [
    { id: 7, title: "課程", selectionMode: "single", required: true },
    { title: "加購", selectionMode: "multiple", required: false },
    { title: "周邊", selectionMode: "multiple", required: false },
  ],
  purchaseItems: [
    { id: 10, name: "Full Pass", amount: 3500, groupId: 7, prices: [{ tierId: 1, amount: 2800 }, { tierId: 2, amount: 3500 }] },
    { name: "Party", amount: 300, groupId: null, groupDraftIndex: 1, prices: [] },
    { name: "T-shirt", amount: 500, groupId: null, groupDraftIndex: 2, prices: [] },
  ],
  groupExclusions: [
    ["id-7", "draft-1"],
    ["id-7", "draft-2"],
  ],
};

describe("票券草稿", () => {
  it("中間插入一段，原本的價格不會跑到別段；移除後回到原樣", () => {
    const inserted = insertTier(drafts, 1, { name: "一般", endsAt: "2027-03-14" });
    const { prices } = inserted.purchaseItems[0];
    expect([0, 1, 2].map((i) => priceAt(prices, inserted.priceTiers, i)?.amount)).toEqual([2800, undefined, 3500]);
    expect(sameTickets(removeTier(inserted, 1), drafts)).toBe(true);
  });

  it("刪除一區：票留著但沒有分區，後面的新區塊與規則跟著往前對", () => {
    const next = removeGroupAt(drafts, 1);
    const keys = next.groups.map(groupKeyOf);
    expect(next.purchaseItems.map(itemGroupKey)).toEqual([keys[0], null, keys[1]]);
    expect(next.groupExclusions).toEqual([[keys[0], keys[1]]]);
  });

  it("空白的新折扣碼不算修改，也不會送出", () => {
    const blank = { code: " ", discountType: "fixed" as const, value: "", usageLimit: "" };
    const next = { ...drafts, coupons: [blank] };
    expect(sameTickets(next, drafts)).toBe(true);
    expect(buildTicketSaveBody(next).coupons).toEqual([]);
  });
});
