/**
 * 取消「已拒絕」後要回到哪個狀態。
 *
 * 拒絕時沒有記下原本的狀態，所以從報名資料推回去：
 * - 現場報名建立時就已收款 → confirmed
 * - 有付款截圖或備註 → reported（待確認）
 * - 其他 → pending（未付款）
 *
 * 線上報名一律不直接回到 confirmed：可能從來沒收到錢，要由主辦再按一次「確認收款」。
 */
export function statusAfterUndoReject(registration: {
  source?: string;
  paymentScreenshotUrl?: string | null;
  paymentNote?: string | null;
}): "pending" | "reported" | "confirmed" {
  if (registration.source === "walk_in") return "confirmed";
  if (registration.paymentScreenshotUrl || registration.paymentNote) return "reported";
  return "pending";
}
