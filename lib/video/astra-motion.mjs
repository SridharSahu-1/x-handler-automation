// Vendored from https://github.com/systoai-design/astra-animation (scripts/motion.mjs), MIT License.
// Copyright (c) 2026 Pragma (trypragma.xyz). Full notice: ./ASTRA-LICENSE
/**
 * All samples are absolute and independent of playback order. Coordinates are Y-up.
 *
 * const contact = beatFrame(2.5, 120, 60, 0.2) // frame 87
 * const eye = samplePath([{t: 0, p: [0, 1, 6]}, {t: 1, p: [1, 2, 4]},
 *                         {t: 3, p: [2, 1, 3]}], frame / 60)
 * const badge = flight((frame - (contact - 24)) / 30, [0, 0, 0], [2, 0, -1],
 *                      {height: 0.6, side: -0.1, bounce: 0.06})
 */

const vec3 = a => Array.isArray(a) && a.length === 3 &&
  Number.isFinite(a[0]) && Number.isFinite(a[1]) && Number.isFinite(a[2])

// Zero-based beats, including subdivisions. Round once to avoid accumulating drift.
export function beatFrame(beat, bpm, fps, offsetSeconds = 0) {
  if (![beat, bpm, fps, offsetSeconds].every(Number.isFinite) || bpm <= 0 || fps <= 0)
    throw new RangeError('Supply finite times and positive BPM and FPS')
  return Math.round((offsetSeconds + beat * 60 / bpm) * fps)
}

// Monotone cubic tangents prevent automatic overshoot on unevenly spaced keys.
function velocity(keys, i, axis) {
  const k = keys[i]
  if (k.v) return k.v[axis]
  const left = keys[i - 1], right = keys[i + 1]
  if (!left || !right) return 0
  const a = k.t - left.t, b = right.t - k.t
  const u = (k.p[axis] - left.p[axis]) / a
  const v = (right.p[axis] - k.p[axis]) / b
  if (u * v <= 0) return 0
  return 3 * (a + b) / ((a + 2 * b) / u + (2 * a + b) / v)
}

// Keys use increasing times. Optional v is velocity per time unit. Ends rest by
// default. Use matching v on adjacent segments to carry motion across a join.
export function samplePath(keys, t) {
  if (!Number.isFinite(t) || !Array.isArray(keys) || !keys.length ||
      keys.some((k, i) => !Number.isFinite(k?.t) || (i && k.t <= keys[i - 1].t) ||
        !vec3(k.p) || (k.v !== undefined && !vec3(k.v))))
    throw new RangeError('Expected a finite sample time and ordered keys with 3D p and optional v')
  const j = keys.findIndex(k => k.t >= t)
  if (j < 0) return keys[keys.length - 1].p.slice()
  if (j === 0 || keys[j].t === t) return keys[j].p.slice()
  const start = keys[j - 1], end = keys[j], dt = end.t - start.t
  const x = (t - start.t) / dt, q = x * x * (3 - 2 * x)
  return start.p.map((p, axis) => p + (end.p[axis] - p) * q +
    dt * x * (1 - x) * ((1 - x) * velocity(keys, j - 1, axis) - x * velocity(keys, j, axis)))
}

// Normalized time. Height (+Y) and side (+X) are midpoint offsets in scene units.
// Bounce is a fraction of height. When enabled, contact occurs at u=0.8 and the
// final fifth is a vertical rebound. Both contact and settlement have zero speed.
export function flight(u, from, to, {height, side = 0, bounce = 0} = {}) {
  if (!vec3(from) || !vec3(to) || ![u, side, bounce].every(Number.isFinite) ||
      bounce < 0 || bounce > 1 || (height !== undefined && !Number.isFinite(height)))
    throw new RangeError('Expected 3D endpoints, finite motion values and bounce in [0, 1]')
  if (u <= 0) return from.slice()
  if (u >= 1) return to.slice()
  const lift = height ?? 0.2 * Math.hypot(...to.map((p, i) => p - from[i]))
  const contact = bounce > 0 ? 0.8 : 1
  const rebound = u >= contact
  const x = rebound ? (u - contact) / (1 - contact) : u / contact
  const arch = 16 * x * x * (1 - x) * (1 - x)
  if (rebound) return [to[0], to[1] + arch * lift * bounce, to[2]]
  const q = x * x * (3 - 2 * x)
  const p = from.map((value, i) => value + (to[i] - value) * q)
  p[0] += side * arch
  p[1] += lift * arch
  return p
}
