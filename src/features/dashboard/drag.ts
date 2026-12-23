/** How far a finger moves before its direction is clear. */
const THRESHOLD = 10;

/** Tells a finger dragging sideways from one that is scrolling the page. */
export class SidewaysDrag {
  private origin: { x: number; y: number } | null = null;
  private dragging = false;

  start(e: PointerEvent) {
    this.origin = { x: e.clientX, y: e.clientY };
    this.dragging = false;
  }

  /** Whether this move is part of a sideways drag. */
  includes(e: PointerEvent): boolean {
    if (!this.origin || !e.buttons) return false;
    const dx = Math.abs(e.clientX - this.origin.x);
    const dy = Math.abs(e.clientY - this.origin.y);
    this.dragging ||= dx > THRESHOLD && dx > dy;
    return this.dragging;
  }
}
