import React, { useEffect, useId, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { AlertCircle, Camera, RefreshCw, X } from 'lucide-react';

interface QRScannerProps {
  open: boolean;
  onClose: () => void;
  onScan: (decodedText: string) => void;
  busy?: boolean;
}

/**
 * Full-screen edge-to-edge live camera QR scanner (like GPay / PhonePe / native Camera).
 * No photo upload and no manual code entry.
 */
export function QRScanner({ open, onClose, onScan, busy = false }: QRScannerProps) {
  const scannerDomId = useId().replace(/:/g, '');
  const html5QrRef = useRef<Html5Qrcode | null>(null);
  const [cameras, setCameras] = useState<Array<{ id: string; label: string }>>([]);
  const [camIndex, setCamIndex] = useState(0);
  const [active, setActive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scannedRef = useRef(false);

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
    setActive(false);
  };

  const startCamera = async (cameraId?: string) => {
    setError(null);
    scannedRef.current = false;
    await stopCamera();

    try {
      const instance = new Html5Qrcode(scannerDomId, { verbose: false });
      html5QrRef.current = instance;

      const config = {
        fps: 15,
        qrbox: (viewW: number, viewH: number) => {
          const size = Math.round(Math.min(viewW, viewH) * 0.68);
          return { width: size, height: size };
        },
        aspectRatio: window.innerHeight / Math.max(window.innerWidth, 1),
      };

      const onDecoded = (decoded: string) => {
        if (scannedRef.current) return;
        scannedRef.current = true;
        void stopCamera();
        onScan(decoded);
      };

      if (cameraId) {
        await instance.start(cameraId, config, onDecoded, () => {});
      } else {
        await instance.start({ facingMode: 'environment' }, config, onDecoded, () => {});
      }
      setActive(true);
    } catch (err: any) {
      const msg = String(err?.message || '');
      setError(
        msg.includes('NotAllowed') || msg.includes('Permission')
          ? 'Camera access denied. Allow camera permission in your browser to scan.'
          : 'Unable to open camera on this device.'
      );
      setActive(false);
    }
  };

  useEffect(() => {
    if (!open) {
      void stopCamera();
      return;
    }

    let cancelled = false;
    // Discover available cameras for quick switching (e.g. DroidCam / front / back)
    Html5Qrcode.getCameras()
      .then((list) => {
        if (cancelled) return;
        setCameras(list.map((c) => ({ id: c.id, label: c.label })));
      })
      .catch(() => {});

    void startCamera();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      cancelled = true;
      window.removeEventListener('keydown', onKeyDown);
      void stopCamera();
    };
  }, [open]);

  const switchCamera = () => {
    if (cameras.length < 2) return;
    const nextIdx = (camIndex + 1) % cameras.length;
    setCamIndex(nextIdx);
    void startCamera(cameras[nextIdx].id);
  };

  if (!open) return null;

  return (
    <div className="fullscreen-scanner" role="dialog" aria-label="Full-screen QR camera scanner" aria-modal="true">
      {/* Edge-to-edge live video mount */}
      <div id={scannerDomId} className="fullscreen-scanner-video" />

      {/* Centered glowing reticle overlay */}
      <div className="fullscreen-scanner-shade" aria-hidden="true">
        <div className="fullscreen-reticle">
          <span className="corner tl" />
          <span className="corner tr" />
          <span className="corner bl" />
          <span className="corner br" />
          {active && <div className="scan-laser" />}
        </div>
      </div>

      {/* Floating Top Bar */}
      <div className="fullscreen-scanner-top">
        <span className="fullscreen-scanner-pill">
          <Camera size={15} aria-hidden="true" />
          Live Camera Scan
        </span>

        <div className="flex items-center gap-2">
          {cameras.length > 1 && (
            <button
              type="button"
              className="fullscreen-icon-btn"
              onClick={switchCamera}
              aria-label="Switch camera"
              title="Switch camera"
            >
              <RefreshCw size={20} aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            className="fullscreen-icon-btn"
            onClick={() => {
              void stopCamera();
              onClose();
            }}
            aria-label="Close scanner"
            title="Close"
          >
            <X size={22} aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Floating Bottom Instruction / Error */}
      <div className="fullscreen-scanner-bottom">
        {error ? (
          <div className="fullscreen-error-box">
            <AlertCircle size={18} style={{ flexShrink: 0 }} />
            <span>{error}</span>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => void startCamera()}>
              Retry
            </button>
          </div>
        ) : (
          <div className="fullscreen-scanner-hint">
            <div style={{ fontWeight: 700, fontSize: '1rem' }}>
              {busy ? 'Collecting sticker…' : 'Point camera at the merchant QR code'}
            </div>
            <div style={{ fontSize: '0.78rem', opacity: 0.8 }}>
              Live scan only · Photo uploads disabled
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
