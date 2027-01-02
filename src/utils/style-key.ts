export function styleKey(style?: Record<string, number> | null, admin = false): string {
  const s = style ?? {};
  return [
    s.body ?? 0,
    s.head ?? 0,
    s.outfit ?? 0,
    s.footwear ?? 0,
    s.glasses ?? 0,
    s.hair ?? 0,
    s.skin ?? 0,
    s.shirt ?? 0,
    s.pants ?? 0,
    s.shoes ?? 0,
    admin ? 1 : 0,
  ].join(',');
}
