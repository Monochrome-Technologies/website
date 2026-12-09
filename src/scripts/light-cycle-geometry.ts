// Shared by the build-time still frame in LightCycle.astro and the race script, so both place walls identically.

export interface TrackPoint {
  /** Distance along the track. Screen position is s minus how far the floor has scrolled. */
  s: number;
  /** Depth from the camera. */
  z: number;
}

export type RiderId = 'a' | 'b';

// Lane depths from the camera, lane 0 farthest.
export const LANES = [1640, 1440, 1240, 1040, 840, 640];

export const EYE_DISTANCE = 600;

export const INITIAL_RIDERS: Record<RiderId, { lane: number; s: number }> = {
  a: { lane: 2, s: 40 },
  b: { lane: 3, s: -35 },
};

// Each wall starts this far behind its rider, so the stage never shows a wall's start.
export const INITIAL_WALL_LENGTH = 2600;

/** Width and 3D transform for a light wall panel running from one point to another. */
export function wallPlacement(from: TrackPoint, to: TrackPoint) {
  const length = Math.hypot(to.s - from.s, to.z - from.z);
  const angleDegrees = (Math.atan2(to.z - from.z, to.s - from.s) * 180) / Math.PI;
  return {
    width: `${(length > 0.01 ? length + 1 : 0).toFixed(2)}px`,
    transform: `translate3d(${from.s.toFixed(2)}px,0,${(EYE_DISTANCE - from.z).toFixed(2)}px) rotateY(${angleDegrees.toFixed(2)}deg)`,
  };
}
