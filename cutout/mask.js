// Turns the model's output into transparency, and judges whether the cut-out can be trusted.
export function readMask(values, size) {
  let low = Infinity;
  let high = -Infinity;
  for (const v of values) { low = Math.min(low, v); high = Math.max(high, v); }
  const range = high - low || 1;
  const alpha = new Uint8ClampedArray(size * size);
  let kept = 0;
  let between = 0;
  let left = size, top = size, right = -1, bottom = -1;
  for (let i = 0; i < alpha.length; i++) {
    const v = (values[i] - low) / range;
    alpha[i] = 255 * (v - 0.3) / 0.4;
    if (v > 0.2 && v < 0.8) between++;
    if (v <= 0.5) continue;
    kept++;
    const x = i % size;
    const y = Math.floor(i / size);
    left = Math.min(left, x); right = Math.max(right, x);
    top = Math.min(top, y); bottom = Math.max(bottom, y);
  }
  const share = kept / alpha.length;
  return {
    alpha,
    box: kept ? { x: left, y: top, width: right - left + 1, height: bottom - top + 1 } : null,
    sure: share >= 0.12 && share <= 0.92 && between / alpha.length <= 0.07,
  };
}
