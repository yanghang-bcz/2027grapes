/**
 * Cross-platform DeviceMotion gravity vector helper.
 * Normalizes iOS vs Android sign conventions and rotates hardware axes into Canvas screen space
 * across 0 / 90 / 180 / 270 degree orientations.
 */

export interface GravityVector {
  /** Normalized horizontal screen fall direction (+1 = right, -1 = left) */
  x: number;
  /** Normalized vertical screen fall direction (+1 = down, -1 = up) */
  y: number;
  /** Strength of in-plane tilt (0 = phone lying flat on table, 1 = vertical) */
  magnitude: number;
}

const DEFAULT_GRAVITY: GravityVector = { x: 0, y: 1, magnitude: 1 };

export function detectIsIOS(): boolean {
  if (typeof navigator === 'undefined') return false;
  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
}

export function getScreenOrientationAngle(): number {
  if (typeof window === 'undefined') return 0;
  if (window.screen?.orientation && typeof window.screen.orientation.angle === 'number') {
    return ((window.screen.orientation.angle % 360) + 360) % 360;
  }
  const legacy = (window as Window & { orientation?: number }).orientation;
  if (typeof legacy === 'number') {
    return ((legacy % 360) + 360) % 360;
  }
  return 0;
}

/**
 * Pure coordinate transform from raw `event.accelerationIncludingGravity` (x, y, z)
 * to normalized Canvas screen-space fall direction `(x: right+, y: down+)`.
 * Smoothly blends back to default downward `(0, 1)` when the phone lies flat on a table.
 */
export function mapDeviceGravityToCanvas(
  rawX: number,
  rawY: number,
  rawZ: number,
  screenAngleDeg: number,
  isIOS: boolean,
): GravityVector {
  if (!Number.isFinite(rawX) || !Number.isFinite(rawY)) {
    return DEFAULT_GRAVITY;
  }

  // Normalize to physical pull-toward-Earth in hardware portrait frame:
  // Android W3C reports upward reaction force (+9.8 up); iOS Safari reports downward pull (-9.8 down).
  const gravDevX = isIOS ? rawX : -rawX;
  const gravDevY = isIOS ? rawY : -rawY;

  const angle = ((Math.round(screenAngleDeg / 90) * 90) % 360 + 360) % 360;

  let canvasX: number;
  let canvasY: number;

  if (angle === 90) {
    // Rotated 90 deg CCW (hardware top on left, hardware left on bottom)
    canvasX = -gravDevY;
    canvasY = -gravDevX;
  } else if (angle === 180) {
    // Upside-down portrait
    canvasX = -gravDevX;
    canvasY = gravDevY;
  } else if (angle === 270) {
    // Rotated 90 deg CW (hardware top on right, hardware right on bottom)
    canvasX = gravDevY;
    canvasY = gravDevX;
  } else {
    // Upright portrait (0 deg)
    canvasX = gravDevX;
    canvasY = -gravDevY;
  }

  const totalG = Math.hypot(gravDevX, gravDevY, Number.isFinite(rawZ) ? rawZ : 0);
  const scale = totalG > 1 ? totalG : 9.81;
  const nx = canvasX / scale;
  const ny = canvasY / scale;
  const planarMag = Math.min(1, Math.hypot(nx, ny));

  // When phone lies flat on a desk (planarMag near 0), smoothly blend to gentle downward snow
  // so flakes never stall motionless in mid-air.
  if (planarMag < 0.08) {
    return { x: 0, y: 1, magnitude: 0.72 };
  }

  const unitX = nx / planarMag;
  const unitY = ny / planarMag;

  if (planarMag < 0.35) {
    const t = (planarMag - 0.08) / (0.35 - 0.08);
    const bx = unitX * t;
    const by = unitY * t + 1 * (1 - t);
    const bLen = Math.hypot(bx, by) || 1;
    return {
      x: bx / bLen,
      y: by / bLen,
      magnitude: 0.72 + 0.28 * t,
    };
  }

  return {
    x: unitX,
    y: unitY,
    magnitude: 1,
  };
}

interface DeviceMotionEventWithPermission {
  requestPermission?: () => Promise<'granted' | 'denied'>;
}

class GravitySensorController {
  private listening = false;
  private active = false;
  private current: GravityVector = { ...DEFAULT_GRAVITY };
  private readonly isIOS = detectIsIOS();

  private handleMotion = (event: DeviceMotionEvent): void => {
    const acc = event.accelerationIncludingGravity;
    if (!acc || acc.x === null || acc.y === null) return;

    this.active = true;
    const angle = getScreenOrientationAngle();
    this.current = mapDeviceGravityToCanvas(
      acc.x,
      acc.y,
      acc.z ?? 0,
      angle,
      this.isIOS,
    );
  };

  private attachListener(): void {
    if (this.listening || typeof window === 'undefined') return;
    if (!('DeviceMotionEvent' in window)) return;
    window.addEventListener('devicemotion', this.handleMotion, { passive: true });
    this.listening = true;
  }

  /**
   * Call synchronously inside a user gesture (e.g., ENABLE SOUND click) for iOS 13+ Safari.
   * Safe no-op on desktop or unsupported browsers.
   */
  public requestPermissionFromGesture(): Promise<boolean> {
    if (typeof window === 'undefined' || !('DeviceMotionEvent' in window)) {
      return Promise.resolve(false);
    }

    const dme = window.DeviceMotionEvent as unknown as DeviceMotionEventWithPermission;
    if (typeof dme.requestPermission === 'function') {
      return dme
        .requestPermission()
        .then((res) => {
          if (res === 'granted') {
            this.attachListener();
            return true;
          }
          return false;
        })
        .catch(() => false);
    }

    // Android / non-gated browsers: attach immediately
    this.attachListener();
    return Promise.resolve(true);
  }

  /** Attach passively on non-gated browsers without waiting for permission prompt */
  public startIfUngated(): void {
    if (typeof window === 'undefined' || !('DeviceMotionEvent' in window)) return;
    const dme = window.DeviceMotionEvent as unknown as DeviceMotionEventWithPermission;
    if (typeof dme.requestPermission !== 'function') {
      this.attachListener();
    }
  }

  public getGravity(): GravityVector {
    return this.active ? this.current : DEFAULT_GRAVITY;
  }

  public isSensorActive(): boolean {
    return this.active;
  }
}

export const gravitySensor = new GravitySensorController();
