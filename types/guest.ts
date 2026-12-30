/** 邀請名單的一位：不付款、沒有 QR Code，和報名分開編號（G1、G2…） */
export type EventGuest = {
  id: number;
  number: number;
  name: string;
  studio: string | null;
  /** 這個人是誰，例如「表演老師」 */
  note: string | null;
  checkedIn: boolean;
  checkedInAt: string | null;
};
