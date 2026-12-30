import { describe, expect, it } from "vitest";
import { statusAfterUndoReject } from "./undo-reject";

describe("statusAfterUndoReject", () => {
  it("線上報名沒有回報過付款 → 未付款", () => {
    expect(
      statusAfterUndoReject({ source: "online", paymentScreenshotUrl: null, paymentNote: null })
    ).toBe("pending");
  });

  it("有截圖或備註 → 待確認", () => {
    expect(statusAfterUndoReject({ source: "online", paymentScreenshotUrl: "https://x/y.png" })).toBe(
      "reported"
    );
    expect(statusAfterUndoReject({ source: "online", paymentNote: "12345" })).toBe("reported");
  });

  it("現場報名 → 已收款", () => {
    expect(statusAfterUndoReject({ source: "walk_in" })).toBe("confirmed");
  });
});
