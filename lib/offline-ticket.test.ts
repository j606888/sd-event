import { describe, expect, it } from "vitest";
import type { PublicEventData } from "@/types/event";
import { parseGuestInput } from "./guest-input";
import { defaultOfflineTicketId, offlineTicketOptions } from "./offline-ticket";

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
