export function reducedMotion() {
  return matchMedia('(prefers-reduced-motion: reduce)').matches;
}
