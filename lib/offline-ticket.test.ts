import { describe, expect, it } from "vitest";
import type { PublicEventData } from "@/types/event";
import { parseGuestInput } from "./guest-input";
import { defaultOfflineTicketId, offlineTicketOptions, toggleOfflineTicket } from "./offline-ticket";

const item = (id: number, extra = {}) => ({ id, name: `T${id}`, amount: 400, ...extra });
const event = (purchaseItems: object[], groups: object[] = []) =>
  ({ purchaseItems, groups }) as unknown as PublicEventData;

describe("offline tickets", () => {
  it("lists each ticket once and leaves out bundles", () => {
    const e = event([item(1), item(2, { seatCount: 2 })], [{ required: false, items: [item(1), item(3)] }]);
    expect(offlineTicketOptions(e).map((i) => i.id)).toEqual([1, 3]);
  });

  it("defaults to the first ticket of a required group", () => {
    const groups = [
      { required: false, items: [item(1)] },
      { required: true, items: [item(2), item(3)] },
    ];
    expect(defaultOfflineTicketId(event([], groups))).toBe(2);
    expect(defaultOfflineTicketId(event([item(5), item(6)]))).toBe(5);
    expect(defaultOfflineTicketId(event([]))).toBeNull();
  });
});

describe("toggleOfflineTicket", () => {
  const groups = [
    { id: 1, selectionMode: "single", required: true, items: [item(1), item(2)], excludesGroupIds: [3] },
    { id: 2, selectionMode: "multiple", required: false, items: [item(3), item(4)] },
    { id: 3, selectionMode: "single", required: false, items: [item(5)], excludesGroupIds: [1] },
  ];
  const e = event([], groups);

  it("adds a ticket from another group", () => {
    expect(toggleOfflineTicket(e, [1], 3)).toEqual([1, 3]);
    expect(toggleOfflineTicket(e, [1, 3], 4)).toEqual([1, 3, 4]);
  });

  it("replaces within a single-choice group and drops excluded groups", () => {
    expect(toggleOfflineTicket(e, [1, 3], 2)).toEqual([3, 2]);
    expect(toggleOfflineTicket(e, [1, 3], 5)).toEqual([3, 5]);
  });

  it("removes a ticket but keeps at least one", () => {
    expect(toggleOfflineTicket(e, [1, 3], 1)).toEqual([3]);
    expect(toggleOfflineTicket(e, [1], 1)).toEqual([1]);
  });

  it("follows allowMultiplePurchase when there are no groups", () => {
    expect(toggleOfflineTicket(event([item(1), item(2)]), [1], 2)).toEqual([2]);
    const multi = { ...event([item(1), item(2)]), allowMultiplePurchase: true };
    expect(toggleOfflineTicket(multi, [1], 2)).toEqual([1, 2]);
  });
});

describe("parseGuestInput", () => {
  it("needs a name only", () => {
    expect(parseGuestInput({ name: " Leo ", studio: "", note: 3 })).toEqual({
      name: "Leo",
      studio: null,
      note: null,
    });
    expect(parseGuestInput({ name: "  " })).toBeNull();
  });
});
