/**
 * 忘記密碼的規則。單獨一個檔、不 import 任何 Node 模組，client 頁面才能直接用。
 */

/** 重設連結的有效時間 */
export const RESET_TOKEN_TTL_MINUTES = 60;
/** 同一個帳號兩次申請至少要隔這麼久，避免有人拿別人的信箱狂按、把對方信箱塞爆 */
export const RESET_REQUEST_COOLDOWN_SECONDS = 60;
export const RESET_PASSWORD_MIN_LENGTH = 6;
