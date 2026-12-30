import { describe, expect, it } from "vitest";
import { buildTicketSaveBody, type TicketDrafts } from "./ticket-draft";
import { parseTicketSave } from "./ticket-save";

const LOCATIONS = new Set([5]);

const drafts: TicketDrafts = {
  priceTiers: [
    { id: 1, name: "早鳥", endsAt: "2027-02-28" },
    { name: "現場", endsAt: "" },
  ],
  groups: [
    { id: 7, title: "課程", selectionMode: "single", required: true },
    { title: "加購", selectionMode: "multiple", required: false },
  ],
  purchaseItems: [
    {
      id: 10,
      name: "Full Pass",
      amount: 3500,
      groupId: 7,
      prices: [
        { tierId: 1, amount: 2800 },
        { tierDraftIndex: 1, amount: 3500 },
      ],
    },
    {
      name: "Party",
      amount: null,
      groupId: null,
      groupDraftIndex: 1,
      prices: [
        { tierId: 1, amount: 300 },
        { tierDraftIndex: 1, amount: 0, available: false },
      ],
    },
  ],
  groupExclusions: [["id-7", "draft-1"]],
  coupons: [{ code: "spring", discountType: "fixed", value: "100", usageLimit: "" }],
  autoCalcAmount: true,
  attendeeFlagLabel: "",
};

const parse = (body: Record<string, unknown>) => parseTicketSave(body, LOCATIONS);
const errorOf = (body: Record<string, unknown>) => {
  const result = parse(body);
  return "error" in result ? result.error : null;
};
/** 從完整的一份改掉一小塊 */
const bodyWith = (patch: Partial<TicketDrafts>) => buildTicketSaveBody({ ...drafts, ...patch });

describe("parseTicketSave", () => {
  it("接受編輯畫面送出的整份設定，新時段與新區塊用位置對應", () => {
    const result = parse(buildTicketSaveBody(drafts));
    if ("error" in result) throw new Error(result.error.key);
    const { value } = result;
    expect(value.tiers.map((t) => t.id)).toEqual([1, null]);
    expect(value.items.map((i) => i.group)).toEqual([0, 1]);
    expect(value.exclusions).toEqual([[0, 1]]);
    expect(value.coupons[0]).toMatchObject({ code: "SPRING", value: 100, usageLimit: null });
    // 基準價取最後一個有販售的時段
    expect(value.items.map((i) => i.amount)).toEqual([3500, 300]);
  });

  it("少了任何一塊就整份拒絕，不能當成清空", () => {
    const body = buildTicketSaveBody(drafts);
    for (const field of ["tiers", "groups", "items", "exclusions", "coupons"]) {
      expect(errorOf({ ...body, [field]: undefined })?.key).toBe("ticketSave.invalid");
    }
    expect(errorOf({})?.key).toBe("ticketSave.invalid");
  });

  it("除了最後一段，每一段都要有截止日，而且要越來越晚", () => {
    const missing = [{ name: "早鳥", endsAt: "" }, drafts.priceTiers[1]];
    expect(errorOf(bodyWith({ priceTiers: missing }))?.key).toBe("ticketSave.tierDeadlineRequired");
    const reversed = [
      { id: 1, name: "早鳥", endsAt: "2027-03-10" },
      { name: "一般", endsAt: "2027-03-01" },
      { name: "現場", endsAt: "" },
    ];
    expect(errorOf(bodyWith({ priceTiers: reversed }))).toEqual({
      key: "ticketSave.tierDeadlineOrder",
      values: { tier: "一般", prev: "早鳥" },
    });
  });

  it("缺價格時說得出是哪張票、哪一段", () => {
    const [pass, party] = drafts.purchaseItems;
    const body = bodyWith({ purchaseItems: [{ ...pass, prices: [{ tierId: 1, amount: 2800 }] }, party] });
    expect(errorOf(body)).toEqual({
      key: "ticketSave.itemPriceRequired",
      values: { item: "Full Pass", tier: "現場" },
    });
  });

  it("停售的票與依組合價的票可以不填價格", () => {
    const [pass, party] = drafts.purchaseItems;
    expect(errorOf(bodyWith({ purchaseItems: [{ ...pass, hidden: true, prices: [] }, party] }))).toBeNull();
    const comboGroup = {
      title: "加購",
      selectionMode: "multiple" as const,
      required: false,
      comboPricing: true,
      combos: [
        {
          count: 1,
          title: null,
          amount: null,
          giftItemId: null,
          prices: [
            { tierId: 1, amount: 500 },
            { tierDraftIndex: 1, amount: 600 },
          ],
        },
      ],
    };
    const groups = [drafts.groups[0], comboGroup];
    expect(errorOf(bodyWith({ groups, purchaseItems: [pass, { ...party, prices: [] }] }))).toBeNull();
    comboGroup.combos[0].prices.pop();
    expect(errorOf(bodyWith({ groups, purchaseItems: [pass, { ...party, prices: [] }] }))).toEqual({
      key: "ticketSave.comboPriceRequired",
      values: { group: "加購", count: 1 },
    });
  });
});
