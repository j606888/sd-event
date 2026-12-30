import {
  pgTable,
  serial,
  text,
  timestamp,
  pgEnum,
  integer,
  boolean,
  primaryKey,
  foreignKey,
  index,
  unique,
  jsonb,
} from "drizzle-orm/pg-core";

// ============ Enums ============
export const userRoleEnum = pgEnum("user_role", ["Organizer"]);
export const teamMemberRoleEnum = pgEnum("team_member_role", ["owner", "member", "staff"]);
export const eventStatusEnum = pgEnum("event_status", ["draft", "published"]);
export const eventTypeEnum = pgEnum("event_type", ["Party", "Workshop", "Festival"]);
export const couponDiscountTypeEnum = pgEnum("coupon_discount_type", ["fixed", "percent"]);

// ============ Users ============
export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  encryptedPassword: text("encrypted_password").notNull(),
  role: userRoleEnum("role").notNull().default("Organizer"),
  activeTeamId: integer("active_team_id").references(() => teams.id, { onDelete: "set null" }),
  /** 站方總管理員；可進入 /admin 並以其他使用者身分唯讀檢視 */
  isSuperAdmin: boolean("is_super_admin").notNull().default(false),
  /** 最後一次登入時間，用於總後台判斷使用者活躍度 */
  lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
  /** 最近使用的介面語言（"zh-TW" | "en"），寄給這個人的通知信用這個語言；null 用預設的繁中 */
  locale: text("locale"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

// ============ Admin Impersonations (總管理員模擬登入稽核) ============
export const adminImpersonations = pgTable("admin_impersonations", {
  id: serial("id").primaryKey(),
  adminUserId: integer("admin_user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  targetUserId: integer("target_user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  startedAt: timestamp("started_at").defaultNow().notNull(),
  endedAt: timestamp("ended_at"),
}, (t) => [
  index("idx_admin_impersonations_admin").on(t.adminUserId),
]);

// ============ Password Reset Tokens (忘記密碼的重設連結) ============
export const passwordResetTokens = pgTable("password_reset_tokens", {
  id: serial("id").primaryKey(),
  userId: integer("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  /** 只存 SHA-256 雜湊；信裡的原始 token 不落地，DB 外洩也拿不到可用的連結 */
  tokenHash: text("token_hash").notNull().unique(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  /** 用過就填上，同一個連結不能改第二次密碼 */
  usedAt: timestamp("used_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => [
  index("idx_password_reset_tokens_user").on(t.userId),
]);

// ============ Teams ============
export const teams = pgTable("teams", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

// ============ Team Members (user ↔ team 多對多) ============
export const teamMembers = pgTable(
  "team_members",
  {
    teamId: integer("team_id")
      .notNull()
      .references(() => teams.id, { onDelete: "cascade" }),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: teamMemberRoleEnum("role").notNull().default("member"),
    /** 有新的線上報名時是否寄通知信（僅管理員可開啟） */
    notifyOnRegistration: boolean("notify_on_registration").notNull().default(false),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => ({ pk: primaryKey({ columns: [t.teamId, t.userId] }) })
);

// ============ Team Invitations (團隊邀請，用於邀請未註冊使用者) ============
export const teamInvitations = pgTable("team_invitations", {
  id: serial("id").primaryKey(),
  teamId: integer("team_id")
    .notNull()
    .references(() => teams.id, { onDelete: "cascade" }),
  email: text("email").notNull(),
  role: teamMemberRoleEnum("role").notNull().default("member"),
  acceptedAt: timestamp("accepted_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// ============ Event Locations (活動地點，依團隊) ============
export const eventLocations = pgTable("event_locations", {
  id: serial("id").primaryKey(),
  teamId: integer("team_id")
    .notNull()
    .references(() => teams.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  googleMapUrl: text("google_map_url"),
  address: text("address"),
  remark: text("remark"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

// ============ Organizers (主辦單位，依團隊) ============
export const organizers = pgTable("organizers", {
  id: serial("id").primaryKey(),
  teamId: integer("team_id")
    .notNull()
    .references(() => teams.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  photoUrl: text("photo_url"),
  instagram: text("instagram"),
  facebook: text("facebook"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

// ============ Bank Infos (銀行資訊，依團隊) ============
export const bankInfos = pgTable("bank_infos", {
  id: serial("id").primaryKey(),
  teamId: integer("team_id")
    .notNull()
    .references(() => teams.id, { onDelete: "cascade" }),
  /** 名稱／備註（僅主辦端看得到），用來區分多組帳戶，如「小明的帳戶」 */
  label: text("label"),
  bankName: text("bank_name").notNull(),
  bankCode: text("bank_code").notNull(),
  account: text("account"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

// ============ LINE Payees (LINE 付款好友，依團隊) ============
/** 參加者用 LINE Pay / LINE 轉帳時要加的好友；每個活動可各自指定 */
export const linePayees = pgTable("line_payees", {
  id: serial("id").primaryKey(),
  teamId: integer("team_id")
    .notNull()
    .references(() => teams.id, { onDelete: "cascade" }),
  /** 名稱／備註（僅主辦端看得到），如「小明（收 LINE Pay）」 */
  label: text("label").notNull(),
  /** LINE ID（如 xiaoming、@abc123）或加好友連結（https://line.me/ti/p/...） */
  lineId: text("line_id").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

// ============ Events ============
export const events = pgTable("events", {
  id: serial("id").primaryKey(),
  /** 公開金鑰：用於不需登入的分享/報名網址，避免暴露數字 ID */
  publicKey: text("public_key").notNull().unique(),
  teamId: integer("team_id")
    .notNull()
    .references(() => teams.id, { onDelete: "cascade" }),
  userId: integer("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  /** 活動類型，用於決定購買項目範本；既有資料 backfill 為 Party */
  type: eventTypeEnum("type").notNull().default("Party"),
  description: text("description"),
  coverUrl: text("cover_url"),
  startAt: timestamp("start_at", { withTimezone: true }).notNull(),
  endAt: timestamp("end_at", { withTimezone: true }).notNull(),
  locationId: integer("location_id").references(() => eventLocations.id, {
    onDelete: "set null",
  }),
  organizerId: integer("organizer_id").references(() => organizers.id, {
    onDelete: "set null",
  }),
  bankInfoId: integer("bank_info_id").references(() => bankInfos.id, {
    onDelete: "set null",
  }),
  linePayeeId: integer("line_payee_id").references(() => linePayees.id, {
    onDelete: "set null",
  }),
  allowMultiplePurchase: boolean("allow_multiple_purchase").default(false),
  autoCalcAmount: boolean("auto_calc_amount").default(false),
  /**
   * 參加者勾選項目名稱（選填），如「參加伸展台比賽」。有值時報名表每位參加者多一個勾選框；
   * 搭配 eventPurchaseItems.minFlagged 可要求某票券至少勾幾位。
   */
  attendeeFlagLabel: text("attendee_flag_label"),
  /**
   * 售票精靈的答案（lib/ticket-plan.ts 的 TicketPlan，含 key → 實際 id 對照）。
   * null = 票券是在進階模式手動設定的。後台依它照精靈的步驟呈現票券、回到某一步修改。
   */
  ticketPlan: jsonb("ticket_plan"),
  /** 套用精靈當下的票券設定指紋；跟目前算出來的不同 = 之後在進階模式手動改過 */
  ticketPlanFingerprint: text("ticket_plan_fingerprint"),
  status: eventStatusEnum("status").notNull().default("published"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (t) => [
  index("idx_events_team_id").on(t.teamId),
]);

// ============ Event Purchase Item Groups (票種群組，如 主票種 / 單堂課 / 加購) ============
export const eventPurchaseItemGroups = pgTable("event_purchase_item_groups", {
  id: serial("id").primaryKey(),
  eventId: integer("event_id")
    .notNull()
    .references(() => events.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  /** "single"（擇一/radio） | "multiple"（可複選/checkbox） */
  selectionMode: text("selection_mode").notNull().default("single"),
  /** 是否必須從此群組選至少一項 */
  required: boolean("required").notNull().default(true),
  /**
   * 組合價（僅 multiple 群組）：為 true 時價格看「勾了幾項」而不是各票單價，
   * 依 eventGroupCombos 的「選 N 項 = 多少錢」計價。見 lib/combo-pricing.ts。
   */
  comboPricing: boolean("combo_pricing").notNull().default(false),
  sortOrder: integer("sort_order").default(0).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (t) => [
  index("idx_purchase_item_groups_event_id").on(t.eventId),
]);

// ============ Event Group Combos (組合價：群組內「選 N 項」的總價) ============
export const eventGroupCombos = pgTable("event_group_combos", {
  id: serial("id").primaryKey(),
  groupId: integer("group_id")
    .notNull()
    .references(() => eventPurchaseItemGroups.id, { onDelete: "cascade" }),
  /** 勾選數量（1..群組票數） */
  count: integer("count").notNull(),
  /** 顯示名稱（選填，如「Full Pass」）；報名明細顯示為「Full Pass（A、B、C）」 */
  title: text("title"),
  /** fallback 價（無時段時用；有時段時 = 最後一段價格），同 eventPurchaseItems.amount */
  amount: integer("amount").notNull(),
  /** 達到此數量時附贈的票（其他群組的票，金額 0）；null = 無附贈 */
  giftItemId: integer("gift_item_id").references(() => eventPurchaseItems.id, {
    onDelete: "set null",
  }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (t) => [
  unique("uniq_group_combo_count").on(t.groupId, t.count),
  index("idx_group_combos_group_id").on(t.groupId),
]);

// ============ Event Group Combo Prices (組合價於各時段的價格) ============
export const eventGroupComboPrices = pgTable("event_group_combo_prices", {
  id: serial("id").primaryKey(),
  comboId: integer("combo_id")
    .notNull()
    .references(() => eventGroupCombos.id, { onDelete: "cascade" }),
  tierId: integer("tier_id")
    .notNull()
    .references(() => eventPriceTiers.id, { onDelete: "cascade" }),
  amount: integer("amount").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (t) => [
  unique("uniq_combo_tier").on(t.comboId, t.tierId),
  index("idx_combo_prices_combo_id").on(t.comboId),
]);

// ============ Event Purchase Items (購買項目) ============
export const eventPurchaseItems = pgTable("event_purchase_items", {
  id: serial("id").primaryKey(),
  eventId: integer("event_id")
    .notNull()
    .references(() => events.id, { onDelete: "cascade" }),
  /** 所屬票種群組；null = 此活動未使用群組（沿用舊模型） */
  groupId: integer("group_id").references(() => eventPurchaseItemGroups.id, {
    onDelete: "set null",
  }),
  name: text("name").notNull(),
  amount: integer("amount").notNull(),
  /**
   * 一張票含幾位參加者。1 = 一般票（價格 × 參加者人數）；
   * >1 = 套票（如雙人票）：價格為整組價、不乘人數，且選了此票的報名參加者人數必須剛好等於此值。
   */
  seatCount: integer("seat_count").notNull().default(1),
  /** 票券說明（選填），顯示於報名表票券名稱下方，例如套票的參加條件 */
  description: text("description"),
  /** 選了此票的報名至少要有幾位參加者勾選活動的 attendeeFlagLabel；0 = 不要求 */
  minFlagged: integer("min_flagged").notNull().default(0),
  /**
   * 這張票的上課時間（選填）：同一活動不同堂課在不同日期／時段時用。
   * 兩者同時有值或同時為 null；null = 沿用活動的時間。
   */
  startAt: timestamp("start_at", { withTimezone: true }),
  endAt: timestamp("end_at", { withTimezone: true }),
  /** 這張票的場地（選填，團隊場地清單）；null = 沿用活動的場地 */
  locationId: integer("location_id").references(() => eventLocations.id, {
    onDelete: "set null",
  }),
  /** 為 true 時不顯示於公開報名表，仍保留於後台與既有報名紀錄 */
  hidden: boolean("hidden").default(false).notNull(),
  sortOrder: integer("sort_order").default(0),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (t) => [
  index("idx_purchase_items_event_id").on(t.eventId),
]);

// ============ Event Price Tiers (票價時段，如 早鳥 / 一般 / 現場) ============
export const eventPriceTiers = pgTable("event_price_tiers", {
  id: serial("id").primaryKey(),
  eventId: integer("event_id")
    .notNull()
    .references(() => events.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  /** 此時段截止時間（含）；最後一段（fallback，如「現場/一般」）為 null = 永不過期 */
  endsAt: timestamp("ends_at", { withTimezone: true }),
  sortOrder: integer("sort_order").default(0).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (t) => [
  index("idx_price_tiers_event_id").on(t.eventId),
]);

// ============ Event Purchase Item Prices (購買項目於各時段的價格) ============
export const eventPurchaseItemPrices = pgTable("event_purchase_item_prices", {
  id: serial("id").primaryKey(),
  purchaseItemId: integer("purchase_item_id")
    .notNull()
    .references(() => eventPurchaseItems.id, { onDelete: "cascade" }),
  tierId: integer("tier_id")
    .notNull()
    .references(() => eventPriceTiers.id, { onDelete: "cascade" }),
  amount: integer("amount").notNull(),
  /**
   * false = 此項目在這個時段不販售（如「1+1 早鳥優惠票」只在早鳥段開賣，之後顯示已截止）。
   * 此時 amount 無意義（存 0）。沒有列的時段仍沿用項目 fallback amount（舊行為）。
   */
  available: boolean("available").notNull().default(true),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (t) => [
  unique("uniq_item_tier").on(t.purchaseItemId, t.tierId),
  index("idx_item_prices_item_id").on(t.purchaseItemId),
]);

// ============ Event Group Exclusions (票種群組互斥：選了 A 群組即鎖住 B 群組) ============
// 對稱關係，寫入時正規化 groupAId < groupBId 以避免 (A,B)/(B,A) 重複。
export const eventGroupExclusions = pgTable("event_group_exclusions", {
  id: serial("id").primaryKey(),
  eventId: integer("event_id")
    .notNull()
    .references(() => events.id, { onDelete: "cascade" }),
  groupAId: integer("group_a_id")
    .notNull()
    .references(() => eventPurchaseItemGroups.id, { onDelete: "cascade" }),
  groupBId: integer("group_b_id")
    .notNull()
    .references(() => eventPurchaseItemGroups.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (t) => [
  unique("uniq_group_exclusion_pair").on(t.groupAId, t.groupBId),
  index("idx_group_exclusions_event_id").on(t.eventId),
]);

// ============ Event Coupons (折扣碼) ============
// 僅在伺服器能權威計算金額的活動（群組模式或 autoCalcAmount）生效。
export const eventCoupons = pgTable("event_coupons", {
  id: serial("id").primaryKey(),
  eventId: integer("event_id")
    .notNull()
    .references(() => events.id, { onDelete: "cascade" }),
  /** 正規化（trim + 大寫）後儲存，查詢亦以正規化後比對 → 不分大小寫 */
  code: text("code").notNull(),
  discountType: couponDiscountTypeEnum("discount_type").notNull(),
  /** fixed: 整筆報名折抵的 TWD 金額；percent: 折扣百分比 1–100（10 = 九折） */
  value: integer("value").notNull(),
  /** 可使用的報名筆數上限；null = 不限 */
  usageLimit: integer("usage_limit"),
  /** 已使用筆數；報名 transaction 內原子遞增。取消/拒絕報名不回補。 */
  usedCount: integer("used_count").notNull().default(0),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (t) => [
  unique("uniq_coupon_event_code").on(t.eventId, t.code),
  index("idx_coupons_event_id").on(t.eventId),
]);

// ============ Event Notice Items (須知項目) ============
export const eventNoticeItems = pgTable("event_notice_items", {
  id: serial("id").primaryKey(),
  eventId: integer("event_id")
    .notNull()
    .references(() => events.id, { onDelete: "cascade" }),
  content: text("content").notNull(),
  sortOrder: integer("sort_order").default(0),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (t) => [
  index("idx_notice_items_event_id").on(t.eventId),
]);

// ============ Event Registrations (報名記錄) ============
export const eventRegistrations = pgTable("event_registrations", {
  id: serial("id").primaryKey(),
  /** 公開金鑰：用於不需登入的查看/付款回報網址 */
  registrationKey: text("registration_key").notNull().unique(),
  eventId: integer("event_id")
    .notNull()
    .references(() => events.id, { onDelete: "cascade" }),
  purchaseItemId: integer("purchase_item_id")
    .references(() => eventPurchaseItems.id, { onDelete: "set null" }),
  /**
   * 這場活動的第幾筆報名（#1、#2…），網址 /events/[eventId]/[number] 用它找人。
   * 由資料庫 trigger（set_event_registration_number，見 migration 0023）在 INSERT 時編號，
   * 程式不用給值；隱藏、退款都不會重編。
   */
  number: integer("number").notNull().default(0),
  /** 聯絡人資訊（現場、線下報名可只填姓名，故電話/信箱允許為空） */
  contactName: text("contact_name").notNull(),
  contactPhone: text("contact_phone"),
  contactEmail: text("contact_email"),
  /**
   * 報名來源："online"（公開表單）| "walk_in"（當天在門口建立）|
   * "offline"（認識的人事先跟主辦報名，由主辦補登）
   */
  source: text("source").notNull().default("online"),
  /** 線下報名是報給誰（如「尚恩」）；選單的選項就是團隊填過的值，不另外存一張表 */
  receivedBy: text("received_by"),
  /** 付款資訊 */
  paymentMethod: text("payment_method"), // "Line Pay", "Bank Transfer", "Other", "Cash"
  /** 實付金額（已折扣）；原價 = totalAmount + discountAmount */
  totalAmount: integer("total_amount").notNull(),
  /** 使用的折扣碼；coupon 被刪除後仍以快照欄位保留顯示資訊 */
  couponId: integer("coupon_id").references(() => eventCoupons.id, {
    onDelete: "set null",
  }),
  /** 折扣碼字面快照 */
  couponCode: text("coupon_code"),
  /** 折抵金額快照 */
  discountAmount: integer("discount_amount").notNull().default(0),
  /** 付款狀態 */
  paymentStatus: text("payment_status").notNull().default("pending"), // "pending", "reported", "confirmed", "rejected", "refunded"
  /** 付款回報資訊 */
  paymentScreenshotUrl: text("payment_screenshot_url"),
  paymentNote: text("payment_note"), // 銀行末五碼或其他訊息
  /** 退款紀錄（paymentStatus = "refunded" 時才有值；一律全額退款，金額即 totalAmount） */
  refundedAt: timestamp("refunded_at"),
  refundMethod: text("refund_method"), // "Bank Transfer", "Line Pay", "Cash"
  refundNote: text("refund_note"),
  refundedByUserId: integer("refunded_by_user_id").references(() => users.id, {
    onDelete: "set null",
  }),
  /** 管理員可將報名標記為隱藏，在報名詳情頁可再取消隱藏 */
  hidden: boolean("hidden").default(false).notNull(),
  /** 報名當下的介面語言（"zh-TW" | "en"），寄給報名者的信用這個語言；現場報名與舊資料為 null，用預設的繁中 */
  locale: text("locale"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (t) => [
  index("idx_reg_event_id").on(t.eventId),
  index("idx_reg_reg_key").on(t.registrationKey),
  unique("uniq_reg_event_number").on(t.eventId, t.number),
]);

// ============ Event Guests (邀請名單) ============
// 受邀的老師、DJ、評審：不付款、沒有 QR 憑證，也不算進報名人數與收入，所以不放在報名記錄裡。
export const eventGuests = pgTable("event_guests", {
  id: serial("id").primaryKey(),
  eventId: integer("event_id")
    .notNull()
    .references(() => events.id, { onDelete: "cascade" }),
  /** 邀請名單自己的編號（G1、G2…），與報名的 # 編號分開 */
  number: integer("number").notNull(),
  name: text("name").notNull(),
  /** 來自哪間教室 */
  studio: text("studio"),
  /** 這個人是誰（如「表演老師」） */
  note: text("note"),
  checkedIn: boolean("checked_in").default(false).notNull(),
  checkedInAt: timestamp("checked_in_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (t) => [
  unique("uniq_guest_event_number").on(t.eventId, t.number),
]);

// ============ Event Registration Purchase Items (報名購買項目，用於多選) ============
export const eventRegistrationPurchaseItems = pgTable(
  "event_registration_purchase_items",
  {
    id: serial("id").primaryKey(),
    registrationId: integer("registration_id").notNull(),
    purchaseItemId: integer("purchase_item_id").notNull(),
    quantity: integer("quantity").notNull().default(1),
    /** 報名當下解析出的單價（含時段）快照；舊資料為 null */
    unitAmount: integer("unit_amount"),
    /** 報名當下生效的時段名稱（純記錄用）；無時段或舊資料為 null */
    tierName: text("tier_name"),
    /** 組合價的顯示名稱快照（如「Full Pass」）；同名的列在明細合併顯示。非組合價為 null */
    comboTitle: text("combo_title"),
    /** 組合價附贈的票（金額 0） */
    isGift: boolean("is_gift").notNull().default(false),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [
    foreignKey({
      name: "erpi_registration_id_fk",
      columns: [t.registrationId],
      foreignColumns: [eventRegistrations.id],
    }).onDelete("cascade"),
    foreignKey({
      name: "erpi_purchase_item_id_fk",
      columns: [t.purchaseItemId],
      foreignColumns: [eventPurchaseItems.id],
    }).onDelete("cascade"),
    index("idx_erpi_reg_id").on(t.registrationId),
    index("idx_erpi_item_id").on(t.purchaseItemId),
  ]
);

// ============ Event Attendees (參加者) ============
export const eventAttendees = pgTable("event_attendees", {
  id: serial("id").primaryKey(),
  registrationId: integer("registration_id")
    .notNull()
    .references(() => eventRegistrations.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  role: text("role").notNull(), // "Leader", "Follower", "Not sure"
  /** 是否勾選活動的 attendeeFlagLabel（如參加伸展台比賽） */
  flagged: boolean("flagged").default(false).notNull(),
  checkedIn: boolean("checked_in").default(false).notNull(),
  checkedInAt: timestamp("checked_in_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (t) => [
  index("idx_attendees_reg_id").on(t.registrationId),
]);
