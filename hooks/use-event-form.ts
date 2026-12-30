"use client";

import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { useUploadThing } from "@/lib/uploadthing";
import type { EventType } from "@/lib/event-templates";
import { taipeiDateTimeLocal, fromTaipeiDateTimeLocal } from "@/lib/format-event-date";

export type DrawerType = null | "location" | "organizer" | "bank" | "linePayee";

export type EventFormInitialData = {
  id: number;
  teamId: number;
  type: EventType;
  title: string;
  description: string | null;
  coverUrl: string | null;
  startAt: string;
  endAt: string;
  locationId: number | null;
  organizerId: number | null;
  bankInfoId: number | null;
  linePayeeId?: number | null;
  /** "draft" | "published"；草稿可以先缺地點與收款帳戶 */
  status?: string;
};

export type Location = { id: number; name: string; address?: string | null };
type Organizer = {
  id: number;
  name: string;
  photoUrl: string | null;
  instagram: string | null;
  facebook: string | null;
};
type BankInfo = {
  id: number;
  label: string | null;
  bankName: string;
  bankCode: string;
  account: string | null;
};

type LinePayee = { id: number; label: string; lineId: string };

const idValue = (id: number | null | undefined) => (id != null && Number.isInteger(id) ? String(id) : "");

function datetimeLocalToISO(datetimeLocal: string): string {
  return fromTaipeiDateTimeLocal(datetimeLocal) ?? new Date().toISOString();
}

type UseEventFormParams = {
  teamId: number;
  eventId: number;
  initialData: EventFormInitialData;
};

/**
 * 編輯活動資訊（標題、描述、封面、時間地點、主辦與收款）的表單狀態。
 * 改了什麼都只在畫面上，按「儲存」才寫入；`reset()` 回到上次存好的樣子。
 */
export function useEventForm({ teamId, eventId, initialData }: UseEventFormParams) {
  const t = useTranslations("eventForm");
  const [drawer, setDrawer] = useState<DrawerType>(null);
  const [type, setType] = useState<EventType>(initialData.type);
  const [locationId, setLocationId] = useState<string>("");
  const [organizerId, setOrganizerId] = useState<string>("");
  const [bankInfoId, setBankInfoId] = useState<string>("");
  const [linePayeeId, setLinePayeeId] = useState<string>("");
  const [locations, setLocations] = useState<Location[]>([]);
  const [organizers, setOrganizers] = useState<Organizer[]>([]);
  const [bankInfos, setBankInfos] = useState<BankInfo[]>([]);
  const [linePayees, setLinePayees] = useState<LinePayee[]>([]);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [startAt, setStartAt] = useState("");
  const [endAt, setEndAt] = useState("");
  const [coverUrl, setCoverUrl] = useState<string | null>(null);
  const [selectedCoverFile, setSelectedCoverFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  // 有沒有還沒按「儲存」的修改
  const [dirty, setDirty] = useState(false);

  /** 包住欄位的 setter，追蹤有沒有還沒儲存的修改 */
  const markDirty = <A extends unknown[]>(fn: (...args: A) => void) => {
    return (...args: A) => {
      setDirty(true);
      fn(...args);
    };
  };

  const { startUpload: startCoverUpload, isUploading: isUploadingCover } =
    useUploadThing("eventCover", {
      onClientUploadComplete: (res) => {
        const first = res?.[0];
        const url =
          first &&
          ("url" in first
            ? first.url
            : (first as { ufsUrl?: string }).ufsUrl);
        if (url) {
          setCoverUrl(url);
          if (previewUrl) {
            URL.revokeObjectURL(previewUrl);
            setPreviewUrl(null);
          }
          setSelectedCoverFile(null);
        }
      },
      onUploadError: (err) => {
        console.error("Cover upload error:", err);
        setSaveError(t("errors.coverUploadFailed"));
      },
    });

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const fetchLocations = useCallback(async () => {
    const res = await fetch(`/api/teams/${teamId}/locations`, {
      credentials: "include",
    });
    if (res.ok) {
      const data = await res.json();
      setLocations(data.locations ?? []);
    }
  }, [teamId]);

  const fetchOrganizers = useCallback(async () => {
    const res = await fetch(`/api/teams/${teamId}/organizers`, {
      credentials: "include",
    });
    if (res.ok) {
      const data = await res.json();
      setOrganizers(data.organizers ?? []);
    }
  }, [teamId]);

  const fetchBankInfos = useCallback(async () => {
    const res = await fetch(`/api/teams/${teamId}/bank-infos`, {
      credentials: "include",
    });
    if (res.ok) {
      const data = await res.json();
      setBankInfos(data.bankInfos ?? []);
    }
  }, [teamId]);

  const fetchLinePayees = useCallback(async () => {
    const res = await fetch(`/api/teams/${teamId}/line-payees`, {
      credentials: "include",
    });
    if (res.ok) {
      const data = await res.json();
      setLinePayees(data.linePayees ?? []);
    }
  }, [teamId]);

  useEffect(() => {
    fetchLocations();
    fetchOrganizers();
    fetchBankInfos();
    fetchLinePayees();
  }, [fetchLocations, fetchOrganizers, fetchBankInfos, fetchLinePayees]);

  /** 回到上次存好的內容（打開編輯、取消時） */
  const reset = useCallback(() => {
    setType(initialData.type);
    setTitle(initialData.title);
    setDescription(initialData.description ?? "");
    setCoverUrl(initialData.coverUrl);
    setSelectedCoverFile(null);
    setPreviewUrl(null);
    setStartAt(taipeiDateTimeLocal(initialData.startAt));
    setEndAt(taipeiDateTimeLocal(initialData.endAt));
    setLocationId(idValue(initialData.locationId));
    setOrganizerId(idValue(initialData.organizerId));
    setBankInfoId(idValue(initialData.bankInfoId));
    setLinePayeeId(idValue(initialData.linePayeeId));
    setSaveError(null);
    setDirty(false);
  }, [initialData]);

  const openDrawer = (type: DrawerType) => () => {
    setDrawer(type);
  };

  const closeDrawer = () => {
    setDrawer(null);
  };

  const handleStartAtChange = (value: string) => {
    setStartAt(value);
    if (value) {
      const startDate = new Date(value);
      if (!isNaN(startDate.getTime())) {
        const endDate = new Date(startDate.getTime() + 60 * 60 * 1000);
        const currentEndDate = endAt ? new Date(endAt) : null;
        if (!currentEndDate || currentEndDate <= startDate) {
          const year = endDate.getFullYear();
          const month = String(endDate.getMonth() + 1).padStart(2, "0");
          const day = String(endDate.getDate()).padStart(2, "0");
          const hours = String(endDate.getHours()).padStart(2, "0");
          const minutes = String(endDate.getMinutes()).padStart(2, "0");
          setEndAt(`${year}-${month}-${day}T${hours}:${minutes}`);
        }
      }
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      setSaveError(t("errors.notAnImage"));
      return;
    }

    if (file.size > 4 * 1024 * 1024) {
      setSaveError(t("errors.imageTooLarge"));
      return;
    }

    setSelectedCoverFile(file);
    setSaveError(null);

    const preview = URL.createObjectURL(file);
    setPreviewUrl(preview);
  };

  const removeCover = () => {
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
      setSelectedCoverFile(null);
    } else {
      setCoverUrl(null);
    }
  };

  // 新增完直接選起來
  const handleLocationSuccess = async (locationId: number) => {
    await fetchLocations();
    setLocationId(String(locationId));
    setDirty(true);
    setDrawer(null);
  };

  const handleOrganizerSuccess = async (organizerId: number) => {
    await fetchOrganizers();
    setOrganizerId(String(organizerId));
    setDirty(true);
    setDrawer(null);
  };

  const handleBankInfoSuccess = async (bankInfoId: number) => {
    await fetchBankInfos();
    setBankInfoId(String(bankInfoId));
    setDirty(true);
    setDrawer(null);
  };

  const handleLinePayeeSuccess = async (linePayeeId: number) => {
    await fetchLinePayees();
    setLinePayeeId(String(linePayeeId));
    setDirty(true);
    setDrawer(null);
  };

  /** 寫入活動；成功回傳存好的活動，失敗回 null（原因在 saveError） */
  const save = async (): Promise<EventFormInitialData | null> => {
    setSaveError(null);
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setSaveError(t("validation.titleRequired"));
      return null;
    }
    // 草稿可以先缺地點與收款帳戶（建立時「之後再填」，發布前才要補）；主辦單位選填
    const mustBeComplete = initialData.status === "published";
    if (mustBeComplete && !locationId.trim()) {
      setSaveError(t("validation.locationRequired"));
      return null;
    }
    if (mustBeComplete && !bankInfoId.trim()) {
      setSaveError(t("validation.bankInfoRequired"));
      return null;
    }
    setSaving(true);
    try {
      let finalCoverUrl = coverUrl;
      if (selectedCoverFile) {
        try {
          const uploadResult = await startCoverUpload([selectedCoverFile]);
          if (!uploadResult || uploadResult.length === 0) {
            throw new Error(t("errors.uploadFailed"));
          }
          const first = uploadResult[0];
          finalCoverUrl =
            first &&
            ("url" in first
              ? first.url
              : (first as { ufsUrl?: string }).ufsUrl) ||
            null;
          if (!finalCoverUrl) {
            throw new Error(t("errors.uploadUrlMissing"));
          }
        } catch (uploadError) {
          console.error("Upload error:", uploadError);
          setSaveError(
            uploadError instanceof Error ? uploadError.message : t("errors.coverUploadFailed")
          );
          return null;
        }
      }
      const res = await fetch(`/api/events/${eventId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          type,
          title: trimmedTitle,
          description: description.trim() || null,
          coverUrl: finalCoverUrl || null,
          startAt: datetimeLocalToISO(startAt),
          endAt: datetimeLocalToISO(endAt),
          locationId: locationId ? Number(locationId) : null,
          organizerId: organizerId ? Number(organizerId) : null,
          bankInfoId: bankInfoId ? Number(bankInfoId) : null,
          linePayeeId: linePayeeId ? Number(linePayeeId) : null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.event) {
        setSaveError(data.error || t("errors.updateFailed"));
        return null;
      }
      setDirty(false);
      return data.event as EventFormInitialData;
    } catch {
      setSaveError(t("errors.updateFailed"));
      return null;
    } finally {
      setSaving(false);
    }
  };

  return {
    drawer,
    type,
    locationId,
    organizerId,
    bankInfoId,
    linePayeeId,
    locations,
    organizers,
    bankInfos,
    linePayees,
    title,
    description,
    startAt,
    endAt,
    coverUrl,
    previewUrl,
    isUploadingCover,
    saveError,
    saving,
    dirty,
    setType: markDirty(setType),
    setTitle: markDirty(setTitle),
    setDescription: markDirty(setDescription),
    setEndAt: markDirty(setEndAt),
    setLocationId: markDirty(setLocationId),
    setOrganizerId: markDirty(setOrganizerId),
    setBankInfoId: markDirty(setBankInfoId),
    setLinePayeeId: markDirty(setLinePayeeId),
    handleStartAtChange: markDirty(handleStartAtChange),
    handleFileSelect: markDirty(handleFileSelect),
    removeCover: markDirty(removeCover),
    openDrawer,
    closeDrawer,
    handleLocationSuccess,
    handleOrganizerSuccess,
    handleBankInfoSuccess,
    handleLinePayeeSuccess,
    reset,
    save,
  };
}

export type UseEventFormReturn = ReturnType<typeof useEventForm>;
