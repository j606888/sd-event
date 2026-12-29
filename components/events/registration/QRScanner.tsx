"use client";

import { useEffect, useRef, useState } from "react";
import { Html5Qrcode } from "html5-qrcode";
import { useTranslations } from "next-intl";
import { X, AlertCircle, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CheckInSheet } from "@/components/events/door/CheckInSheet";
import { useCheckIn, useUpdateRegistration } from "@/hooks/use-registrations";
import { ScannedRegistrationDetail } from "./ScannedRegistrationDetail";
import type { ScannedRegistration } from "@/types/registration";

type QRScannerProps = {
  eventId: number;
  /** 驗票人員為 false：掃描結果不顯示金額 */
  canSeeMoney?: boolean;
  onClose: () => void;
  /** 提供時於掃描畫面顯示「現場報名」按鈕 */
  onWalkIn?: () => void;
};

export function QRScanner({
  eventId,
  canSeeMoney = true,
  onClose,
  onWalkIn,
}: QRScannerProps) {
  const t = useTranslations("registration.scan");
  const tDoor = useTranslations("events.door");
  const tCommon = useTranslations("common");
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState<string | null>(null);
  const [scannedRegistration, setScannedRegistration] = useState<ScannedRegistration | null>(null);

  const [confirming, setConfirming] = useState(false);
  // 相機每秒會讀到同一張碼好幾次；處理中就不再收，免得晚回來的舊資料蓋掉剛寫入的入場狀態
  const processingRef = useRef(false);
  const checkIn = useCheckIn(String(eventId));
  const updateRegistration = useUpdateRegistration(String(eventId));

  const parseQRCode = (decodedText: string): string | null => {
    try {
      const data = JSON.parse(decodedText);
      if (data.registrationKey && typeof data.registrationKey === "string") {
        return data.registrationKey;
      }
    } catch (e) {
      // Try parsing as direct registration key (if it's just a string)
      if (typeof decodedText === "string" && decodedText.length > 0) {
        return decodedText;
      }
    }
    return null;
  };

  const fetchRegistrationData = async (registrationKey: string) => {
    if (processingRef.current) return;
    processingRef.current = true;
    try {
      const res = await fetch(`/api/registrations/${encodeURIComponent(registrationKey)}`, {
        credentials: "include",
      });

      if (!res.ok) {
        throw new Error(t("loadFailed"));
      }

      const data = await res.json().catch(() => ({}));

      if (data?.registration && data?.attendees && data?.event) {
        // Verify this registration belongs to the current event
        if (data.registration.eventId !== eventId) {
          setError(t("wrongEvent"));
          setTimeout(() => {
            setError(null);
            processingRef.current = false;
          }, 3000);
          return;
        }

        // Stop scanning and show registration details
        if (scannerRef.current) {
          try {
            await scannerRef.current.stop();
            setScanning(false);
          } catch (e) {
            // Ignore stop errors
          }
        }

        setScannedRegistration({
          id: data.registration.id,
          registrationKey: data.registration.registrationKey,
          contactName: data.registration.contactName,
          totalAmount: data.registration.totalAmount,
          paymentStatus: data.registration.paymentStatus,
          purchaseItem: data.purchaseItem
            ? {
                id: data.purchaseItem.id,
                name: data.purchaseItem.name,
                amount: data.purchaseItem.amount,
              }
            : null,
          purchaseItems: data.purchaseItems ?? undefined,
          attendeeFlagLabel: data.event.attendeeFlagLabel ?? null,
          attendees: data.attendees.map((a: any) => ({
            id: a.id,
            name: a.name,
            role: a.role,
            flagged: a.flagged === true,
            checkedIn: a.checkedIn || false,
            checkedInAt: a.checkedInAt,
          })),
        });
        // 掃到就直接問要不要入場，不用再找按鈕；退款或已入場的停在明細頁說明原因
        setConfirming(
          data.registration.paymentStatus !== "refunded" &&
            data.attendees.some((a: { checkedIn?: boolean }) => !a.checkedIn)
        );
      } else {
        throw new Error(t("invalidData"));
      }
    } catch (err) {
      console.error("Failed to fetch registration:", err);
      setError(t("loadFailed"));
      setRetryKey(registrationKey);
      processingRef.current = false;
    }
  };

  const confirmEntry = async (attendeeIds: number[], markPaid: boolean) => {
    if (!scannedRegistration) return;
    // 每一步寫入後就更新畫面：中途失敗再按一次，不會重複收款或重複入場
    if (markPaid) {
      await updateRegistration.mutateAsync({
        registrationId: scannedRegistration.id,
        patch: { paymentStatus: "confirmed" },
      });
      setScannedRegistration((prev) => prev && { ...prev, paymentStatus: "confirmed" });
    }
    for (const id of attendeeIds) {
      await checkIn.mutateAsync(id);
      setScannedRegistration(
        (prev) =>
          prev && {
            ...prev,
            attendees: prev.attendees.map((a) =>
              a.id === id ? { ...a, checkedIn: true, checkedInAt: new Date().toISOString() } : a
            ),
          }
      );
    }
    setConfirming(false);
  };

  const startScanning = async () => {
    let scanner: Html5Qrcode;
    try {
      scanner = new Html5Qrcode("qr-reader");
      scannerRef.current = scanner;
    } catch (err) {
      console.error("Failed to create scanner:", err);
      return;
    }

    try {
      await scanner.start(
        { facingMode: "environment" }, // Use back camera
        {
          fps: 10,
          qrbox: { width: 250, height: 250 },
        },
        (decodedText: string) => {
          const registrationKey = parseQRCode(decodedText);
          if (registrationKey) {
            fetchRegistrationData(registrationKey);
          } else {
            setError(t("invalidQr"));
            setTimeout(() => setError(null), 2000);
          }
        },
        (_errorMessage: string) => {
          // Ignore scanning errors (they're frequent during scanning)
        }
      );
      // 相機還在啟動時畫面就關掉了：補關一次，鏡頭才不會一直亮著
      if (scannerRef.current !== scanner) {
        await scanner.stop().catch(() => {});
        return;
      }
      setScanning(true);
    } catch (err) {
      if (scannerRef.current !== scanner) return;
      console.error("Failed to start scanner:", err);
      setError(t("cameraFailed"));
    }
  };

  // 掃描框在畫面上時才啟動相機。「掃下一位」要等掃描框重新出現才能再啟動，所以跟著 hasResult 走，
  // 不能在按鈕裡直接呼叫（那時掃描框還不存在，相機會啟動失敗）
  const hasResult = scannedRegistration !== null;
  useEffect(() => {
    if (hasResult) return;
    void startScanning();
    return () => {
      const scanner = scannerRef.current;
      scannerRef.current = null;
      if (scanner?.isScanning) scanner.stop().catch(() => {});
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasResult]);

  const handleBackToScanner = () => {
    setScannedRegistration(null);
    setConfirming(false);
    processingRef.current = false;
    setError(null);
    setRetryKey(null);
  };

  // Show registration detail if scanned
  if (scannedRegistration) {
    return (
      <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
        <div className="bg-white rounded-lg w-full max-w-md max-h-[90vh] overflow-y-auto">
          {/* Header */}
          <div className="flex items-center justify-between p-4 border-b border-gray-200 sticky top-0 bg-white">
            <h2 className="text-lg font-semibold text-gray-900">{t("title")}</h2>
            <button
              onClick={onClose}
              className="p-1 text-gray-400 hover:text-gray-600"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Registration Detail */}
          <div className="p-4">
            <ScannedRegistrationDetail
              registration={scannedRegistration}
              canSeeMoney={canSeeMoney}
              onBack={handleBackToScanner}
              onRequestCheckIn={() => setConfirming(true)}
            />
          </div>
        </div>
        {confirming && (
          <CheckInSheet
            registration={{
              ...scannedRegistration,
              totalAmount: scannedRegistration.totalAmount,
              itemSummary: (
                scannedRegistration.purchaseItems ??
                (scannedRegistration.purchaseItem ? [scannedRegistration.purchaseItem] : [])
              )
                .map((item) => item.name)
                .join(tDoor("nameSeparator")),
            }}
            canManage={canSeeMoney}
            onClose={() => setConfirming(false)}
            onConfirm={confirmEntry}
          />
        )}
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
      <div className="bg-white rounded-lg w-full max-w-md overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-gray-200">
          <h2 className="text-lg font-semibold text-gray-900">{t("title")}</h2>
          <button
            onClick={onClose}
            className="p-1 text-gray-400 hover:text-gray-600"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scanner */}
        <div className="p-4">
          <div
            id="qr-reader"
            className="w-full rounded-lg overflow-hidden"
            style={{ minHeight: "300px" }}
          />

          {error && (
            <div className="mt-4 p-3 bg-red-50 border border-red-200 rounded-lg text-red-700">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-5 h-5 shrink-0" />
                <span className="text-sm">{error}</span>
              </div>
              {retryKey && (
                <Button
                  size="sm"
                  variant="outline"
                  className="mt-2 w-full border-red-200 text-red-700 hover:bg-red-100"
                  onClick={() => {
                    const key = retryKey;
                    setError(null);
                    setRetryKey(null);
                    fetchRegistrationData(key);
                  }}
                >
                  {t("retry")}
                </Button>
              )}
            </div>
          )}

          {scanning && !error && (
            <p className="mt-4 text-center text-sm text-gray-500">
              {t("aimHint")}
            </p>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-gray-200 space-y-2">
          {onWalkIn && (
            <Button
              onClick={onWalkIn}
              className="w-full gap-1.5 bg-brand text-ink hover:bg-brand-hover"
            >
              <UserPlus className="w-4 h-4" />
              <span>{t("walkIn")}</span>
            </Button>
          )}
          <Button
            onClick={onClose}
            variant="outline"
            className="w-full"
          >
            {tCommon("close")}
          </Button>
        </div>
      </div>
    </div>
  );
}
