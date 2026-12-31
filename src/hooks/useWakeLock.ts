import { useCallback, useEffect, useRef, useState } from 'react';

export function useWakeLock() {
  const sentinelRef = useRef<WakeLockSentinel | null>(null);
  const desiredRef = useRef(false);
  const [active, setActive] = useState(false);

  const requestWakeLock = useCallback(async () => {
    desiredRef.current = true;
    if (typeof navigator === 'undefined' || !('wakeLock' in navigator)) return false;

    if (sentinelRef.current && !sentinelRef.current.released) {
      setActive(true);
      return true;
    }

    try {
      const sentinel = await navigator.wakeLock.request('screen');
      sentinelRef.current = sentinel;
      setActive(true);
      sentinel.addEventListener('release', () => {
        setActive(false);
      });
      return true;
    } catch {
      // Expected on iOS WeChat WKWebView or low-battery mode
      setActive(false);
      return false;
    }
  }, []);

  const releaseWakeLock = useCallback(async () => {
    desiredRef.current = false;
    const current = sentinelRef.current;
    sentinelRef.current = null;
    setActive(false);
    if (current && !current.released) {
      try {
        await current.release();
      } catch {
        // Ignore release errors when browser already released sentinel
      }
    }
  }, []);

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'visible' && desiredRef.current) {
        void requestWakeLock();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      void releaseWakeLock();
    };
  }, [requestWakeLock, releaseWakeLock]);

  return { active, requestWakeLock, releaseWakeLock };
}
