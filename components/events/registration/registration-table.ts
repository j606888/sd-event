/**
 * 報名狀況表格的欄寬。欄寬固定、不看內容，每一列（含邀請名單）才會對齊。
 * 名單夠寬（@2xl）才排成表格，欄數跟著名單寬度加多：
 * - @2xl：電話和 Email 併在姓名下面
 * - @4xl：電話和 Email 合成一欄
 * - @5xl：電話、Email 各一欄
 * 開著右側明細時名單會變窄，所以看的是名單寬度，不是視窗寬度。
 */
export const TABLE_GRID = {
  admin:
    "@2xl:grid @2xl:gap-x-3 @2xl:px-4 @5xl:gap-x-4 " +
    "@2xl:grid-cols-[2.75rem_minmax(0,1.5fr)_minmax(0,1fr)_4.5rem_5.5rem_5rem] " +
    "@4xl:grid-cols-[2.75rem_minmax(0,1.1fr)_minmax(0,1.25fr)_minmax(0,1.1fr)_4.5rem_5.5rem_5rem] " +
    "@5xl:grid-cols-[2.75rem_minmax(0,1.2fr)_7rem_minmax(0,1.35fr)_minmax(0,1.2fr)_5rem_5.5rem_5.5rem]",
  /** 驗票人員：沒有金額，也不能確認收款 */
  staff:
    "@2xl:grid @2xl:gap-x-3 @2xl:px-4 @5xl:gap-x-4 " +
    "@2xl:grid-cols-[2.75rem_minmax(0,1.5fr)_minmax(0,1fr)_5.5rem_1.25rem] " +
    "@4xl:grid-cols-[2.75rem_minmax(0,1.1fr)_minmax(0,1.25fr)_minmax(0,1.1fr)_5.5rem_1.25rem] " +
    "@5xl:grid-cols-[2.75rem_minmax(0,1.2fr)_7rem_minmax(0,1.35fr)_minmax(0,1.2fr)_5.5rem_1.25rem]",
};

/** 手機：一張一張的卡片；表格：一列接一列 */
export const ROW_SHELL =
  "relative rounded-2xl border border-card-border bg-white transition-colors hover:border-brand " +
  "@2xl:rounded-none @2xl:border-0 @2xl:border-t @2xl:border-hairline @2xl:hover:bg-paper";
export const ROW_SELECTED =
  "border-brand bg-brand-soft/50 ring-1 ring-brand @2xl:bg-brand-soft @2xl:ring-0 @2xl:hover:bg-brand-soft";
/** 整列都能點：按鈕鋪滿整列，列裡其他按鈕要疊在上面 */
export const ROW_BUTTON =
  "absolute inset-0 cursor-pointer rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-brand-strong @2xl:rounded-none @2xl:focus-visible:ring-inset";
export const ROW_NUMBER = "font-display text-[15px] font-bold text-muted-ink tabular-nums";
