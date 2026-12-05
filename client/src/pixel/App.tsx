import { useCallback, useEffect, useRef, useState } from 'react';
import { createDefaultPixels, rgbToCss } from '../../../shared/color.js';
import type { PixelRGB } from '../../../shared/types.js';
import {
  loadCameraSettings,
  saveCameraSettings,
  type PersistedCameraSettings,
} from './cameraSettings.js';
import {
  MAX_GRID_SCALE,
  MIN_GRID_SCALE,
  sample16Pixels,
} from './sampler.js';

type FacingMode = 'environment' | 'user';
type ZoomMode = 'hardware' | 'digital';

interface ZoomRange {
  min: number;
  max: number;
  step: number;
}

interface ZoomCapability {
  min?: number;
  max?: number;
  step?: number;
}

type ExtendedCapabilities = MediaTrackCapabilities & {
  zoom?: ZoomCapability;
};

type ExtendedConstraintSet = MediaTrackConstraintSet & {
  zoom?: number;
};

const DIGITAL_ZOOM_RANGE: ZoomRange = { min: 1.0, max: 4.0, step: 0.1 };

function clampZoom(value: number, range: ZoomRange): number {
  const clamped = Math.min(range.max, Math.max(range.min, value));
  return Math.round(clamped * 10) / 10;
}

export function App() {
  const initialSettingsRef = useRef<PersistedCameraSettings | null>(null);
  if (initialSettingsRef.current === null) {
    initialSettingsRef.current = loadCameraSettings();
  }
  const initial = initialSettingsRef.current;

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const wakeLockRef = useRef<WakeLockSentinel | null>(null);
  const inFlightRef = useRef(false);

  const [facingMode, setFacingMode] = useState<FacingMode>('environment');
  const [cameraReady, setCameraReady] = useState(false);
  const [isSending, setIsSending] = useState(true);
  const [menuOpen, setMenuOpen] = useState(false);
  const [pixels, setPixels] = useState<PixelRGB[]>(() => createDefaultPixels());
  const [sendCount, setSendCount] = useState(0);
  const [lastSentAt, setLastSentAt] = useState<string>('--:--:--');
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [zoomMode, setZoomMode] = useState<ZoomMode>('digital');
  const [zoomRange, setZoomRange] = useState<ZoomRange>(DIGITAL_ZOOM_RANGE);
  const [zoom, setZoom] = useState<number>(initial.zoom);
  const [gridScale, setGridScale] = useState<number>(initial.gridScale);

  const zoomRef = useRef(zoom);
  const zoomModeRef = useRef(zoomMode);
  const gridScaleRef = useRef(gridScale);
  zoomRef.current = zoom;
  zoomModeRef.current = zoomMode;
  gridScaleRef.current = gridScale;

  useEffect(() => {
    saveCameraSettings({ zoom, gridScale });
  }, [zoom, gridScale]);

  const acquireWakeLock = useCallback(async () => {
    if (!('wakeLock' in navigator)) {
      return;
    }
    try {
      const sentinel = await navigator.wakeLock.request('screen');
      wakeLockRef.current = sentinel;
      setWakeLockActive(true);
      sentinel.addEventListener('release', () => {
        setWakeLockActive(false);
      });
    } catch {
      setWakeLockActive(false);
    }
  }, []);

  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible' && isSending) {
        void acquireWakeLock();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [acquireWakeLock, isSending]);

  useEffect(() => {
    let cancelled = false;

    async function startCamera() {
      setCameraReady(false);
      setErrorMessage(null);

      if (streamRef.current !== null) {
        for (const track of streamRef.current.getTracks()) {
          track.stop();
        }
        streamRef.current = null;
      }

      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
        setErrorMessage(
          'カメラAPIが利用できません。HTTPS (https://<Mac IP>:3443/pixel) または adb reverse 経由の localhost で開いてください。',
        );
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facingMode },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });

        if (cancelled) {
          for (const track of stream.getTracks()) {
            track.stop();
          }
          return;
        }

        streamRef.current = stream;

        const videoTrack = stream.getVideoTracks()[0];
        if (videoTrack !== undefined && typeof videoTrack.getCapabilities === 'function') {
          const capabilities = videoTrack.getCapabilities() as ExtendedCapabilities;
          const capZoom = capabilities.zoom;
          if (
            capZoom !== undefined &&
            typeof capZoom.min === 'number' &&
            typeof capZoom.max === 'number' &&
            Number.isFinite(capZoom.min) &&
            Number.isFinite(capZoom.max) &&
            capZoom.max > capZoom.min
          ) {
            const nextRange: ZoomRange = {
              min: capZoom.min,
              max: Math.min(8, capZoom.max),
              step:
                typeof capZoom.step === 'number' && capZoom.step > 0
                  ? Math.max(0.1, capZoom.step)
                  : 0.1,
            };
            const clamped = clampZoom(zoomRef.current, nextRange);
            try {
              await videoTrack.applyConstraints({
                advanced: [{ zoom: clamped } as ExtendedConstraintSet],
              });
              setZoomMode('hardware');
              setZoomRange(nextRange);
              setZoom(clamped);
            } catch {
              setZoomMode('digital');
              setZoomRange(DIGITAL_ZOOM_RANGE);
              setZoom((prev) => clampZoom(prev, DIGITAL_ZOOM_RANGE));
            }
          } else {
            setZoomMode('digital');
            setZoomRange(DIGITAL_ZOOM_RANGE);
            setZoom((prev) => clampZoom(prev, DIGITAL_ZOOM_RANGE));
          }
        } else {
          setZoomMode('digital');
          setZoomRange(DIGITAL_ZOOM_RANGE);
          setZoom((prev) => clampZoom(prev, DIGITAL_ZOOM_RANGE));
        }

        const video = videoRef.current;
        if (video !== null) {
          video.srcObject = stream;
          await video.play();
          setCameraReady(true);
          void acquireWakeLock();
        }
      } catch (error) {
        const msg = error instanceof Error ? error.message : String(error);
        setErrorMessage(`カメラ起動エラー: ${msg}`);
      }
    }

    void startCamera();

    return () => {
      cancelled = true;
      if (streamRef.current !== null) {
        for (const track of streamRef.current.getTracks()) {
          track.stop();
        }
        streamRef.current = null;
      }
      if (wakeLockRef.current !== null) {
        void wakeLockRef.current.release().catch(() => undefined);
        wakeLockRef.current = null;
      }
    };
  }, [facingMode, acquireWakeLock]);

  useEffect(() => {
    if (!cameraReady || zoomMode !== 'hardware') {
      return;
    }
    const videoTrack = streamRef.current?.getVideoTracks()[0];
    if (videoTrack === undefined) {
      return;
    }

    void videoTrack
      .applyConstraints({
        advanced: [{ zoom } as ExtendedConstraintSet],
      })
      .catch(() => {
        setZoomMode('digital');
        setZoomRange(DIGITAL_ZOOM_RANGE);
        setZoom((prev) => clampZoom(prev, DIGITAL_ZOOM_RANGE));
      });
  }, [cameraReady, zoomMode, zoom]);

  useEffect(() => {
    if (!cameraReady || !isSending) {
      return;
    }

    const sendFrame = async () => {
      if (inFlightRef.current) {
        return;
      }
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (video === null || canvas === null) {
        return;
      }

      const sampled = sample16Pixels(video, canvas, {
        digitalZoom: zoomModeRef.current === 'digital' ? zoomRef.current : 1,
        gridScale: gridScaleRef.current,
      });
      if (sampled === null) {
        return;
      }

      setPixels(sampled);
      inFlightRef.current = true;
      try {
        const response = await fetch('/pixel', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ pixels: sampled }),
        });

        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }

        setSendCount((prev) => prev + 1);
        setLastSentAt(new Date().toLocaleTimeString('ja-JP', { hour12: false }));
        setErrorMessage(null);
      } catch (error) {
        const msg = error instanceof Error ? error.message : String(error);
        setErrorMessage(`送信エラー: ${msg}`);
      } finally {
        inFlightRef.current = false;
      }
    };

    void sendFrame();
    const timer = window.setInterval(() => {
      void sendFrame();
    }, 1000);

    return () => {
      window.clearInterval(timer);
    };
  }, [cameraReady, isSending]);

  const statusDotClass =
    errorMessage !== null
      ? 'status-dot error'
      : isSending && cameraReady
        ? 'status-dot active'
        : 'status-dot';

  const shortStatusText =
    errorMessage !== null
      ? 'Error'
      : isSending && cameraReady
        ? 'Sending'
        : 'Paused';

  const detailStatusText =
    errorMessage !== null
      ? 'Error'
      : isSending && cameraReady
        ? 'Sending 1Hz'
        : 'Paused';

  const targetSizePx = Math.round(16 + gridScale * 14);
  const fillSizePx = Math.max(6, Math.round(targetSizePx * 0.46));

  return (
    <main className="pixel-fullscreen">
      <video
        ref={videoRef}
        className="camera-video"
        style={
          zoomMode === 'digital' && zoom > 1
            ? { transform: `scale(${zoom})` }
            : undefined
        }
        playsInline
        muted
        autoPlay
      />

      <div
        className="sample-overlay"
        aria-hidden="true"
        style={{
          width: `${gridScale * 100}%`,
          height: `${gridScale * 100}%`,
        }}
      >
        {pixels.map((pixel, idx) => (
          <div key={idx} className="sample-cell">
            <div
              className="sample-target"
              style={{ width: `${targetSizePx}px`, height: `${targetSizePx}px` }}
            >
              <span
                className="sample-target-fill"
                style={{
                  width: `${fillSizePx}px`,
                  height: `${fillSizePx}px`,
                  backgroundColor: rgbToCss(pixel),
                }}
              />
            </div>
          </div>
        ))}
      </div>

      <canvas ref={canvasRef} hidden />

      {errorMessage !== null && !menuOpen && (
        <div className="floating-error" role="alert">
          {errorMessage}
        </div>
      )}

      <div className="bottom-left-status" aria-live="polite">
        <span className={statusDotClass} />
        <span className="status-text">{shortStatusText}</span>
      </div>

      <button
        type="button"
        className="meatball-button"
        aria-label="メニューを開く"
        aria-expanded={menuOpen}
        onClick={() => setMenuOpen(true)}
      >
        <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
          <circle cx="5" cy="12" r="2.1" fill="currentColor" />
          <circle cx="12" cy="12" r="2.1" fill="currentColor" />
          <circle cx="19" cy="12" r="2.1" fill="currentColor" />
        </svg>
      </button>

      {menuOpen && (
        <div
          className="menu-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="ステータスと設定"
          onClick={() => setMenuOpen(false)}
        >
          <div className="menu-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="menu-header">
              <div className="menu-status-heading">
                <span className={statusDotClass} />
                <span>{detailStatusText}</span>
              </div>
              <button
                type="button"
                className="close-button"
                aria-label="閉じる"
                onClick={() => setMenuOpen(false)}
              >
                ×
              </button>
            </div>

            {errorMessage !== null && <div className="error-banner">{errorMessage}</div>}

            <section className="info-card">
              <label className="slider-control">
                <div className="slider-header">
                  <span>カメラズーム ({zoomMode === 'hardware' ? 'カメラ' : 'デジタル'})</span>
                  <strong>{zoom.toFixed(1)}x</strong>
                </div>
                <input
                  type="range"
                  min={zoomRange.min}
                  max={zoomRange.max}
                  step={zoomRange.step}
                  value={zoom}
                  onChange={(e) => setZoom(Number(e.target.value))}
                  className="pixel-slider"
                />
              </label>

              <label className="slider-control">
                <div className="slider-header">
                  <span>サンプリング縮尺</span>
                  <strong>{Math.round(gridScale * 100)}%</strong>
                </div>
                <input
                  type="range"
                  min={MIN_GRID_SCALE}
                  max={MAX_GRID_SCALE}
                  step={0.05}
                  value={gridScale}
                  onChange={(e) => setGridScale(Number(e.target.value))}
                  className="pixel-slider"
                />
              </label>
            </section>

            <section className="info-card">
              <div className="info-row">
                <span>通信状態</span>
                <strong>{detailStatusText}</strong>
              </div>
              <div className="info-row">
                <span>送信回数</span>
                <strong>{sendCount}</strong>
              </div>
              <div className="info-row">
                <span>最終送信時刻</span>
                <strong>{lastSentAt}</strong>
              </div>
              <div className="info-row">
                <span>Wake Lock (スリープ防止)</span>
                <strong>{wakeLockActive ? '有効' : '無効'}</strong>
              </div>
              <div className="info-row">
                <span>カメラ</span>
                <strong>{facingMode === 'environment' ? '背面' : '前面'}</strong>
              </div>
            </section>

            <div className="mini-grid" aria-label="Sampled 4x4 Grid">
              {pixels.map((pixel, idx) => (
                <div
                  key={idx}
                  className="mini-cell"
                  style={{ backgroundColor: rgbToCss(pixel) }}
                />
              ))}
            </div>

            <div className="controls-row">
              <button
                type="button"
                className={isSending ? 'btn danger' : 'btn primary'}
                disabled={!cameraReady}
                onClick={() => setIsSending((prev) => !prev)}
              >
                {isSending ? '送信停止' : '送信開始'}
              </button>
              <button
                type="button"
                className="btn"
                onClick={() =>
                  setFacingMode((prev) =>
                    prev === 'environment' ? 'user' : 'environment',
                  )
                }
              >
                カメラ切替 ({facingMode === 'environment' ? '背面' : '前面'})
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
