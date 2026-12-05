// Subpixel translation can round the painted extent slightly below 44px.
// Check both layout and painted size, so a scaled-down control still fails.
export function hasFullTouchTarget({ width, height, layoutWidth, layoutHeight }) {
  return layoutWidth >= 44 && layoutHeight >= 44 && width >= 44 - 0.001 && height >= 44 - 0.001;
}
