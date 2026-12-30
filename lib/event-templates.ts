/** 活動類型；建立活動時決定問答的起始答案 */
export type EventType = "Party" | "Workshop" | "Festival";

/**
 * 類型選單。
 * 說明文字依介面語系翻譯：`eventForm.typeDescriptions.<value>`。
 */
export const EVENT_TYPES: {
  value: EventType;
  label: string;
}[] = [
  { value: "Party", label: "Party" },
  { value: "Workshop", label: "Workshop" },
  { value: "Festival", label: "Festival" },
];

export function isEventType(value: unknown): value is EventType {
  return value === "Party" || value === "Workshop" || value === "Festival";
}
