import React, { useEffect, useId, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';

interface QRScannerProps {
  open: boolean;
  onClose: () => void;
  onScan: (decodedText: string) => void;
  busy?: boolean;
}

/**
 * Pure unobstructed live camera QR scanner inside the rounded digicam frame.
 * No HUD icons, no battery, no timestamp, no photo upload, no manual input.
 */
export function QRScanner({ open, onClose, onScan, busy = false }: QRScannerProps) {
  const scannerDomId = useId().replace(/:/g, '');
  const html5QrRef = useRef<Html5Qrcode | null>(null);
  const scannedRef = useRef(false);
  const [error, setError] = useState<string | null>(null);

  const stopCamera = async () => {
    const instance = html5QrRef.current;
    if (instance) {
      try {
        if (instance.isScanning) await instance.stop();
        instance.clear();
      } catch {
        // ignore stop errors
      }
      html5QrRef.current = null;
    }
  };

  const startCamera = async () => {
    setError(null);
    scannedRef.current = false;
    await stopCamera();

    try {
      const instance = new Html5Qrcode(scannerDomId, { verbose: false });
      html5QrRef.current = instance;

      await instance.start(
        { facingMode: 'environment' },
        {
          fps: 15,
          qrbox: (viewW: number, viewH: number) => {
            const size = Math.round(Math.min(viewW, viewH) * 0.8);
            return { width: size, height: size };
          },
        },
        (decoded) => {
          if (scannedRef.current) return;
          scannedRef.current = true;
          void stopCamera();
          onScan(decoded);
        },
        () => {}
      );
    } catch (err: any) {
      const msg = String(err?.message || '');
      setError(
        msg.includes('NotAllowed') || msg.includes('Permission')
          ? 'Camera access denied. Allow camera permission to scan.'
          : 'Unable to open camera on this device.'
      );
    }
  };

  useEffect(() => {
    if (!open) {
      void stopCamera();
      return;
    }
    void startCamera();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      void stopCamera();
    };
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="digicam-backdrop"
      role="dialog"
      aria-label="Camera QR Scanner"
      aria-modal="true"
      onClick={() => {
        void stopCamera();
        onClose();
      }}
    >
      <div className="digicam-body" onClick={(e) => e.stopPropagation()}>
        <div className="digicam-bezel" style={{ padding: 10 }}>
          <div className="digicam-screen">
            <div id={scannerDomId} className="digicam-video" />

            {busy && <div className="digicam-status-pill">Adding sticker…</div>}

            {error && (
              <div className="digicam-error">
                <span>{error}</span>
                <button type="button" className="btn btn-primary btn-sm" onClick={() => void startCamera()}>
                  Retry
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
