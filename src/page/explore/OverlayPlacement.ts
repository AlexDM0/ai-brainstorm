import type { NodeBox, Size } from './GraphViewport.ts';

const HINT_GAP_PIXELS = 8;
const POPOVER_GAP_PIXELS = 10;
const POPOVER_INDENT_PIXELS = 40;
const AREA_MARGIN_PIXELS = 8;

/** A hint is centred under its balloon by the style sheet; a popover also looks for room. */
export type OverlayKind = 'hint' | 'popover';

interface CornerPlace {
  left: number;
  top:  number;
}

/** Puts an overlay under its balloon; a popover moves above it, or sideways, to stay inside the area. */
export function overlayPlacement(kind: OverlayKind, balloon: NodeBox, overlay: Size, area: Size): CornerPlace {
  const balloonBottom = balloon.y + balloon.height / 2;

  if (kind === 'hint') return { left: balloon.x, top: balloonBottom + HINT_GAP_PIXELS };
  const below = balloonBottom + POPOVER_GAP_PIXELS;
  const above = balloon.y - balloon.height / 2 - POPOVER_GAP_PIXELS - overlay.height;
  const fitsBelow = below + overlay.height <= area.height - AREA_MARGIN_PIXELS;

  return {
    left: Math.min(Math.max(balloon.x - POPOVER_INDENT_PIXELS, AREA_MARGIN_PIXELS), area.width - overlay.width - AREA_MARGIN_PIXELS),
    top:  Math.max(fitsBelow ? below : above, AREA_MARGIN_PIXELS),
  };
}
