export function cn(...inputs: unknown[]) {
  return inputs
    .flatMap((v) => {
      if (!v) return [];
      if (typeof v === 'string') return [v];
      if (Array.isArray(v)) return v.filter(Boolean);
      if (typeof v === 'object') {
        return Object.entries(v as Record<string, unknown>)
          .filter(([, on]) => Boolean(on))
          .map(([k]) => k);
      }
      return [];
    })
    .join(' ');
}
