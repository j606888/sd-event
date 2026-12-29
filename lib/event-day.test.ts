import { describe, expect, it } from "vitest";
import { isEventDay } from "./event-day";

const start = "2026-12-31T12:00:00.000Z"; // 台北 12/31 20:00
const end = "2026-12-31T18:00:00.000Z"; // 台北 1/1 02:00

describe("isEventDay", () => {
  it("starts at midnight Taipei time on the first day", () => {
    expect(isEventDay(start, end, new Date("2026-12-30T15:59:59Z"))).toBe(false);
    expect(isEventDay(start, end, new Date("2026-12-30T16:00:00Z"))).toBe(true);
  });
  it("lasts until the event ends, past midnight", () => {
    expect(isEventDay(start, end, new Date("2026-12-31T17:59:00Z"))).toBe(true);
    expect(isEventDay(start, end, new Date("2026-12-31T18:00:01Z"))).toBe(false);
  });
  it("is false for unusable dates", () => {
    expect(isEventDay("", end)).toBe(false);
  });
});
