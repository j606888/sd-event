import { describe, expect, it } from "vitest";
import {
  entryLabel,
  entryPath,
  entryRefFromPath,
  guestMatchesSearch,
  parseEntryRef,
  parseNumberSearch,
} from "./registration-number";

describe("parseEntryRef", () => {
  it("reads registration and guest numbers", () => {
    expect(parseEntryRef("12")).toEqual({ kind: "registration", number: 12 });
    expect(parseEntryRef("g1")).toEqual({ kind: "guest", number: 1 });
    expect(parseEntryRef("G1")).toEqual({ kind: "guest", number: 1 });
  });

  it("rejects anything else", () => {
    for (const s of ["", "0", "01", "scan", "1.5", "-1", "g", "99999999999", undefined]) {
      expect(parseEntryRef(s)).toBeNull();
    }
  });
});

describe("entryRefFromPath / entryPath", () => {
  it("round-trips", () => {
    for (const path of ["/events/19/12", "/events/19/g3", "/events/19"]) {
      expect(entryPath(19, entryRefFromPath(path))).toBe(path);
    }
  });

  it("ignores other event pages", () => {
    expect(entryRefFromPath("/events/19/scan")).toBeNull();
    expect(entryRefFromPath("/events/locations")).toBeNull();
  });

  it("labels", () => {
    expect(entryLabel({ kind: "registration", number: 12 })).toBe("#12");
    expect(entryLabel({ kind: "guest", number: 1 })).toBe("G1");
  });
});

describe("parseNumberSearch", () => {
  it("treats #12 as exact and 12 as a maybe", () => {
    expect(parseNumberSearch("#12")).toEqual({ number: 12, exact: true });
    expect(parseNumberSearch("12")).toEqual({ number: 12, exact: false });
  });

  it("leaves names and phone numbers alone", () => {
    for (const s of ["", "0912", "09123", "12345", "Amy", "a12"]) {
      expect(parseNumberSearch(s)).toBeNull();
    }
  });
});

describe("guestMatchesSearch", () => {
  const guest = { number: 1, name: "Leo", studio: "月光舞蹈教室", note: null };
  it("matches name, studio and number", () => {
    for (const q of ["", "leo", "月光", "g1", "1"]) expect(guestMatchesSearch(guest, q)).toBe(true);
    for (const q of ["mia", "g2", "#1"]) expect(guestMatchesSearch(guest, q)).toBe(false);
  });
});
