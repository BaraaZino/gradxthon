/**
 * Where the visitor is on the line, shared between the page and the 3D world without re-rendering React.
 * Positions are counted in stops: 0 is the welcome screen and n is station n.
 */
export class JourneyMotion {
  /** The stop the scroll position points to. Fractions are between two stops. */
  target = 0;
  /** The position the camera has reached. It trails the target, so movement stays smooth. */
  current = 0;
  /** Set while the camera flies straight to a distant stop. */
  flyingTo: number | null = null;
  /** How far the visitor has turned and zoomed the scene by hand. */
  turn = 0;
  zoom = 1;
  /** How far the visitor has dragged the campus map, in screen pixels. */
  readonly pan = { x: 0, y: 0 };
  /** True while the camera looks at the campus map, where a drag moves the map instead of turning the scene. */
  onMap = false;
  /** Goes up by one each time there is something to celebrate. */
  celebrations = 0;
  /** What the camera is looking at, so light and shadows can follow it. */
  readonly focus = { x: 0, y: 0, z: 0, radius: 10, distance: 40 };
  private listeners = new Set<() => void>();

  moveTo(position: number) {
    this.target = position;
    this.changed();
  }

  /** Called by the camera with the position it has reached. */
  arrive(position: number) {
    this.current = position;
  }

  lookAt(target: { x: number; y: number; z: number }, radius: number, distance: number) {
    Object.assign(this.focus, { x: target.x, y: target.y, z: target.z, radius, distance });
  }

  flyTo(stop: number) {
    this.flyingTo = stop;
    this.resetView();
  }

  land() {
    this.flyingTo = null;
  }

  celebrate() {
    this.celebrations += 1;
    this.changed();
  }

  turnBy(radians: number) {
    this.turn = Math.max(-1.3, Math.min(1.3, this.turn + radians));
    this.changed();
  }

  zoomBy(factor: number) {
    this.zoom = Math.max(0.35, Math.min(1.4, this.zoom * factor));
    this.changed();
  }

  /** Called by the world as the camera reaches or leaves the campus map. Leaving it re-centres the map. */
  setOnMap(onMap: boolean) {
    this.onMap = onMap;
    if (!onMap) this.pan.x = this.pan.y = 0;
  }

  panBy(dx: number, dy: number) {
    this.pan.x += dx;
    this.pan.y += dy;
    this.changed();
  }

  resetView() {
    this.turn = 0;
    this.zoom = 1;
    this.pan.x = this.pan.y = 0;
    this.changed();
  }

  /** Lets the 3D world redraw on demand when its own animation is off. */
  onChange(listener: () => void) {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  }

  private changed() {
    this.listeners.forEach((listener) => listener());
  }
}
