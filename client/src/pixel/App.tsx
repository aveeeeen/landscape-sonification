import { useCallback, useEffect, useRef, useState } from 'react';
import { createDefaultPixels, rgbToCss } from '../../../shared/color.js';
import type { PixelRGB } from '../../../shared/types.js';
import { sample16Pixels } from './sampler.js';

type FacingMode = 'environment' | 'user';

export function App() {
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

      const sampled = sample16Pixels(video, canvas);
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

  return (
    <main className="pixel-fullscreen">
      <video ref={videoRef} className="camera-video" playsInline muted autoPlay />

      <div className="sample-overlay" aria-hidden="true">
        {pixels.map((pixel, idx) => (
          <div key={idx} className="sample-cell">
            <div className="sample-target">
              <span
                className="sample-target-fill"
                style={{ backgroundColor: rgbToCss(pixel) }}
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
