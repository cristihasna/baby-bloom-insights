import { fontsReady } from '@/knit/palette';

/** Canvas text drawn before the font arrives uses a fallback, so canvases redraw when this turns true. */
export const fonts = $state({ ready: false });

fontsReady().then(
  () => (fonts.ready = true),
  () => undefined,
);
