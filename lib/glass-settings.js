export const GLASS_TRANSPARENCY_STORAGE_KEY = 'examApp_glassTransparency';
export const DEFAULT_GLASS_TRANSPARENCY = 50;

/**
 * Clamp a transparency percentage to the 0..100 integer range.
 */
export function clampGlassTransparency(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return DEFAULT_GLASS_TRANSPARENCY;
  return Math.max(0, Math.min(100, Math.round(num)));
}

/**
 * Read persisted glass transparency from localStorage safely during SSR/client load.
 */
export function getStoredGlassTransparency() {
  if (typeof window === 'undefined') return DEFAULT_GLASS_TRANSPARENCY;
  try {
    const raw = localStorage.getItem(GLASS_TRANSPARENCY_STORAGE_KEY);
    if (raw === null || raw === '') return DEFAULT_GLASS_TRANSPARENCY;
    return clampGlassTransparency(raw);
  } catch {
    return DEFAULT_GLASS_TRANSPARENCY;
  }
}

/**
 * Compute CSS custom properties mapping 0% (frosted solid) <-> 50% (balanced) <-> 100% (crystal clear).
 */
export function computeGlassCssVars(value) {
  const t = clampGlassTransparency(value);
  const isDenser = t <= 50;
  const lowFrac = isDenser ? (50 - t) / 50 : 0;
  const highFrac = !isDenser ? (t - 50) / 50 : 0;

  const lerp = (at0, at50, at100) => {
    if (isDenser) return at50 + (at0 - at50) * lowFrac;
    return at50 + (at100 - at50) * highFrac;
  };

  return {
    '--lg-tint-opacity': lerp(1, 1, 0.06).toFixed(3),
    '--lg-frost-fill': lerp(0.84, 0, 0).toFixed(3),
    '--lg-rim-opacity': lerp(0.85, 1, 0.72).toFixed(3),
    '--lg-pill-light-a': lerp(0.92, 0.52, 0.08).toFixed(3),
    '--lg-pill-dark-a': lerp(0.88, 0.36, 0.05).toFixed(3),
    '--lg-pill-hover-light-a': lerp(0.96, 0.72, 0.18).toFixed(3),
    '--lg-pill-hover-dark-a': lerp(0.94, 0.48, 0.12).toFixed(3),
    '--lg-input-light-a': lerp(0.92, 0.55, 0.08).toFixed(3),
    '--lg-input-dark-a': lerp(0.88, 0.36, 0.05).toFixed(3),
    '--lg-panel-light-a': lerp(0.96, 0.78, 0.14).toFixed(3),
    '--lg-panel-dark-a': lerp(0.95, 0.76, 0.14).toFixed(3),
    '--lg-subpanel-light-a': lerp(0.9, 0.48, 0.06).toFixed(3),
    '--lg-subpanel-dark-a': lerp(0.84, 0.28, 0.03).toFixed(3),
  };
}

/**
 * Apply glass transparency CSS custom properties to the document root.
 */
export function applyGlassTransparency(value) {
  if (typeof document === 'undefined') return;
  const vars = computeGlassCssVars(value);
  const rootStyle = document.documentElement.style;
  for (const [key, val] of Object.entries(vars)) {
    rootStyle.setProperty(key, val);
  }
}
