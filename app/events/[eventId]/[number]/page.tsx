import { notFound } from "next/navigation";
import { parseEntryRef } from "@/lib/registration-number";
import EventDetailPage from "../page";

/**
 * /events/19/12、/events/19/g1：活動頁直接打開這一位的明細。
 * 畫面就是活動頁本身，它自己從網址讀出要開哪一位（hooks/use-entry-ref.ts）。
 */
export default async function EventEntryPage({ params }: { params: Promise<{ number: string }> }) {
  if (!parseEntryRef((await params).number)) notFound();
  return <EventDetailPage />;
}
