import React, { useEffect, useId, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { AlertCircle, RefreshCw, ScanLine, Zap, ZapOff } from 'lucide-react';

interface QRScannerProps {
  open: boolean;
  onClose: () => void;
  onScan: (decodedText: string) => void;
  busy?: boolean;
}

function formatRetroDate(d: Date): { date: string; time: string } {
  const months = ['JAN.', 'FEB.', 'MAR.', 'APR.', 'MAY', 'JUN.', 'JUL.', 'AUG.', 'SEP.', 'OCT.', 'NOV.', 'DEC.'];
  const date = `${months[d.getMonth()]} ${String(d.getDate()).padStart(2, '0')} ${d.getFullYear()}`;
  const hours24 = d.getHours();
  const ampm = hours24 >= 12 ? 'PM' : 'AM';
  const hours12 = hours24 % 12 || 12;
  const mins = String(d.getMinutes()).padStart(2, '0');
  return { date, time: `${hours12}:${mins} ${ampm}` };
}

/**
 * Retro handheld digicam live QR scanner.
 * Pure unobstructed live viewfinder + green battery HUD + live timestamp + bottom control bar.
 * Strictly live camera only — no photo upload, no manual code input.
 */
export function QRScanner({ open, onClose, onScan, busy = false }: QRScannerProps) {
  const scannerDomId = useId().replace(/:/g, '');
  const html5QrRef = useRef<Html5Qrcode | null>(null);
  const scannedRef = useRef(false);

  const [cameras, setCameras] = useState<Array<{ id: string; label: string }>>([]);
  const [camIndex, setCamIndex] = useState(0);
  const [active, setActive] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => new Date());
  const [batteryPct, setBatteryPct] = useState<number>(100);

  // Live retro clock tick
  useEffect(() => {
    if (!open) return;
    setNow(new Date());
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, [open]);

  // Real battery percentage where supported
  useEffect(() => {
    if (!open) return;
    const nav = navigator as Navigator & { getBattery?: () => Promise<{ level: number }> };
    if (typeof nav.getBattery !== 'function') return;
    nav
      .getBattery()
      .then((bat) => setBatteryPct(Math.round((bat.level || 1) * 100)))
      .catch(() => {});
  }, [open]);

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
    setTorchOn(false);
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
          const size = Math.round(Math.min(viewW, viewH) * 0.78);
          return { width: size, height: size };
        },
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
          ? 'Camera access denied. Allow camera permission to scan.'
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
    Html5Qrcode.getCameras()
      .then((list) => {
        if (!cancelled) setCameras(list.map((c) => ({ id: c.id, label: c.label })));
      })
      .catch(() => {});

    void startCamera();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      cancelled = true;
      window.removeEventListener('keydown', onKey);
      void stopCamera();
    };
  }, [open]);

  const toggleTorch = async () => {
    const inst = html5QrRef.current;
    if (!inst || !active) return;
    try {
      const next = !torchOn;
      await inst.applyVideoConstraints({ advanced: [{ torch: next } as MediaTrackConstraintSet] });
      setTorchOn(next);
    } catch {
      // Torch not supported on this camera — silently ignore
    }
  };

  const switchCamera = () => {
    if (cameras.length < 2) return;
    const nextIdx = (camIndex + 1) % cameras.length;
    setCamIndex(nextIdx);
    void startCamera(cameras[nextIdx].id);
  };

  if (!open) return null;

  const stamp = formatRetroDate(now);

  return (
    <div className="digicam-backdrop" role="dialog" aria-label="QR Camera Scanner" aria-modal="true">
      <div className="digicam-body">
        <div className="digicam-bezel">
          {/* Unobstructed rounded live viewfinder */}
          <div className="digicam-screen">
            <div id={scannerDomId} className="digicam-video" />

            {/* Optional subtle scan guide (toggled via bar icon) */}
            {showGuide && active && (
              <div className="digicam-guide" aria-hidden="true">
                <div className="digicam-guide-line" />
              </div>
            )}

            {/* Top-right retro green battery indicator */}
            <div className="digicam-battery" aria-label={`Battery ${batteryPct}%`}>
              <div className="digicam-battery-shell">
                <div
                  className="digicam-battery-fill"
                  style={{ width: `${Math.max(12, Math.min(100, batteryPct))}%` }}
                />
              </div>
              <span className="digicam-battery-cap" />
            </div>

            {/* Bottom-left subtle live scan badge */}
            <div className="digicam-mode-dot" title="Live QR scanning active">
              <ScanLine size={15} strokeWidth={2.4} aria-hidden="true" />
            </div>

            {/* Bottom-right iconic retro timestamp */}
            <div className="digicam-timestamp" aria-hidden="true">
              <div>{stamp.date}</div>
              <div>{stamp.time}</div>
            </div>

            {/* Busy / Error feedback inside screen */}
            {busy && (
              <div className="digicam-status-pill">Adding sticker…</div>
            )}

            {error && (
              <div className="digicam-error">
                <AlertCircle size={18} />
                <span>{error}</span>
                <button type="button" className="btn btn-primary btn-sm" onClick={() => void startCamera()}>
                  Retry
                </button>
              </div>
            )}
          </div>

          {/* Matte-black physical control bar */}
          <div className="digicam-controls">
            <button
              type="button"
              className={`digicam-ctrl-btn${torchOn ? ' is-on' : ''}`}
              onClick={() => void toggleTorch()}
              aria-label="Toggle flash"
              title="Flash"
            >
              {torchOn ? <Zap size={22} fill="currentColor" /> : <ZapOff size={22} />}
            </button>

            <button
              type="button"
              className={`digicam-ctrl-btn${showGuide ? ' is-on' : ''}`}
              onClick={() => setShowGuide((g) => !g)}
              aria-label="Toggle scan guide"
              title="Scan guide"
            >
              <span className="digicam-dots-icon">
                <ScanLine size={20} />
                <span className="digicam-three-dots">
                  <i /><i /><i />
                </span>
              </span>
            </button>

            <button
              type="button"
              className="digicam-ctrl-btn"
              onClick={switchCamera}
              disabled={cameras.length < 2}
              aria-label="Switch camera"
              title={cameras.length > 1 ? 'Switch camera' : 'Single camera'}
            >
              <RefreshCw size={21} />
            </button>

            <button
              type="button"
              className="digicam-ctrl-btn digicam-menu-btn"
              onClick={() => {
                void stopCamera();
                onClose();
              }}
              aria-label="Close camera"
              title="Close camera"
            >
              CLOSE
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
