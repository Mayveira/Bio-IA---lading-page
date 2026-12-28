export function point(index: number, fraction: number, center = 100, radius = 65) {
  const angle = (index * 2 * Math.PI) / 3 - Math.PI / 2;
  return [
    center + radius * fraction * Math.cos(angle),
    center + radius * fraction * Math.sin(angle),
  ] as const;
}
