"use client";

import { useCallback, useMemo, useRef } from "react";
import { usePathname } from "next/navigation";
import { entryPath, entryRefFromPath, type EntryRef } from "@/lib/registration-number";

/**
 * 目前打開的是哪一位，以網址為準（/events/19/12、/events/19/g1）。
 * 用 history API 換網址而不是 router：只有網址變，頁面不重新載入，搜尋與篩選都還在。
 */
export function useEntryRef(eventId: string): {
  entryRef: EntryRef | null;
  open: (ref: EntryRef) => void;
  close: () => void;
} {
  const pathname = usePathname();
  const entryRef = useMemo(() => entryRefFromPath(pathname), [pathname]);
  /** 明細是從名單點開的（多了一筆瀏覽紀錄），關閉時退回去就好 */
  const openedFromList = useRef(false);

  const open = useCallback(
    (ref: EntryRef) => {
      const url = entryPath(eventId, ref);
      if (entryRef) {
        // 已經開著：換一位不多堆瀏覽紀錄，「上一頁」直接回名單
        window.history.replaceState(null, "", url);
      } else {
        openedFromList.current = true;
        window.history.pushState(null, "", url);
      }
    },
    [eventId, entryRef]
  );

  const close = useCallback(() => {
    if (!entryRef) return;
    if (openedFromList.current) window.history.back();
    else window.history.replaceState(null, "", `${entryPath(eventId, null)}?tab=registrations`);
  }, [eventId, entryRef]);

  return { entryRef, open, close };
}
