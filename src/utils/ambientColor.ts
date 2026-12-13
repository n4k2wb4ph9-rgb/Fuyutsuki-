/** Shared, monotonic scaling for artwork-derived backgrounds. */
export function getAmbientColorLevels(intensity: number) {
  const amount = Math.max(0, Math.min(100, Number.isFinite(intensity) ? intensity : 55)) / 100;
  return {
    amount,
    imageOpacity: amount * 0.7,
    gradientOpacity: amount,
  };
}

/** A valid translucent fallback even when a source provides a three-digit hex. */
export function ambientHexGradient(color?: string): string | undefined {
  const match = color?.trim().match(/^#([\da-f]{3}|[\da-f]{6})$/i);
  if (!match) return undefined;
  const hex = match[1].length === 3
    ? [...match[1]].map((digit) => digit + digit).join('')
    : match[1];
  return `linear-gradient(to bottom, #${hex}88 0%, #${hex}55 55%, transparent 100%)`;
}
