/** A moving view that replaces a stop's still one, such as walking with you in the procession. Angles in degrees. */
export interface FollowedView {
  stop: number;
  target: [x: number, y: number, z: number];
  azimuth: number;
  elevation: number;
  radius: number;
  /** Puts the camera exactly here, looking at the target, instead of framing the radius. */
  eye?: [x: number, y: number, z: number];
  /**
   * How much of the stop's own view this replaces, from 0 to 1. Unset, it fades out as the camera leaves the stop.
   * Set, the camera keeps to it exactly, without smoothing, so a scene can script a move through a doorway.
   */
  weight?: number;
  /** The share of the visitor's own turning and zooming that applies here, from 0 to 1. Unset, all of it. */
  freedom?: number;
}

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
  /** True while a vertical swipe is moving the journey, so the scene does not also turn with the finger. */
  paging = false;
  /** True while the camera looks at the campus map, where a drag moves the map instead of turning the scene. */
  onMap = false;
  /** True on stations 8–11 in 3D, where dragging or pinching detaches into a Google-Maps-style free camera. */
  onStadium = false;
  /** True after the user moves the camera manually on stations 8–11, suspending auto-follow until they recenter or change station. */
  freeCamera = false;
  /** Incremental Google-Maps camera gestures consumed each frame by CameraRig while `freeCamera` is active. */
  readonly freeDelta = { panX: 0, panY: 0, turn: 0, tilt: 0, zoom: 1 };
  /** Goes up by one each time there is something to celebrate. */
  celebrations = 0;
  /** The last celebration count already played by the 3D confetti, so remounting from 2D never replays an old burst. */
  celebrationsShown = 0;
  /** What the camera is looking at, so light and shadows can follow it. */
  readonly focus = { x: 0, y: 0, z: 0, radius: 10, distance: 40 };
  /** Set while a scene moves the camera itself at its stop. */
  follow: FollowedView | null = null;
  /** Latest mouse hover position over the 3D scene in client pixels, or null when over UI or outside. */
  pointerHover: { x: number; y: number } | null = null;
  /** Latest short tap (< 8 px move) on the 3D scene in client pixels, with a monotonic counter. */
  pointerTap: { x: number; y: number; seq: number } | null = null;
  private tapSeq = 0;
  /** How far the camera is inside a building, from 0 to 1. Indoors, the sun and the sky's light go out. */
  indoors = 0;
  /** A stop whose celebration waits for the camera to get there. */
  private celebrateAt: number | null = null;
  private listeners = new Set<() => void>();
  private freeListeners = new Set<(active: boolean) => void>();

  moveTo(position: number) {
    this.target = position;
    this.changed();
  }

  /** Called by the camera with the position it has reached. */
  arrive(position: number) {
    this.current = position;
    if (this.celebrateAt !== null && Math.abs(position - this.celebrateAt) < 0.05) {
      this.celebrateAt = null;
      this.celebrate();
    }
  }

  lookAt(target: { x: number; y: number; z: number }, radius: number, distance: number) {
    Object.assign(this.focus, { x: target.x, y: target.y, z: target.z, radius, distance });
  }

  /** Called by a scene that takes the camera inside, with how far in it is, from 0 to 1. */
  setIndoors(amount: number) {
    this.indoors = amount;
  }

  followView(view: FollowedView | null) {
    this.follow = view;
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

  /** Marks all pending celebrations as shown once 3D confetti starts them. */
  consumeCelebration() {
    this.celebrationsShown = this.celebrations;
  }

  /** Celebrates once the camera reaches the stop, not while it is still on the way. */
  celebrateOnArrival(stop: number) {
    this.celebrateAt = stop;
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

  /** Holds the map's drag where the camera stopped it, at the map's edge. Called each frame, so it does not redraw. */
  holdPan(x: number, y: number) {
    this.pan.x = x;
    this.pan.y = y;
  }

  /** Smoothly returns hand pan, turn and zoom to neutral (used before seamless camera cuts). */
  settleView(rate: number) {
    this.turn += (0 - this.turn) * rate;
    this.zoom += (1 - this.zoom) * rate;
    this.pan.x += (0 - this.pan.x) * rate;
    this.pan.y += (0 - this.pan.y) * rate;
  }

  /** Called by the world as the camera enters or leaves stations 8–11. Leaving automatically restores auto-follow. */
  setOnStadium(onStadium: boolean) {
    this.onStadium = onStadium;
    if (!onStadium && this.freeCamera) this.exitFreeCamera();
  }

  /** Detaches the camera from the walking/procession auto-follow into free explore mode on stations 8–11. */
  enterFreeCamera() {
    if (!this.onStadium || this.freeCamera) return;
    this.freeCamera = true;
    this.freeListeners.forEach((listener) => listener(true));
    this.changed();
  }

  /** Smoothly returns the camera to the station's normal animation or default view. */
  exitFreeCamera() {
    this.freeDelta.panX = this.freeDelta.panY = this.freeDelta.turn = this.freeDelta.tilt = 0;
    this.freeDelta.zoom = 1;
    if (!this.freeCamera) return;
    this.freeCamera = false;
    this.freeListeners.forEach((listener) => listener(false));
    this.changed();
  }

  freePanBy(dx: number, dy: number) {
    this.enterFreeCamera();
    this.freeDelta.panX += dx;
    this.freeDelta.panY += dy;
    this.changed();
  }

  freeOrbitBy(dTurn: number, dTilt: number) {
    this.enterFreeCamera();
    this.freeDelta.turn += dTurn;
    this.freeDelta.tilt += dTilt;
    this.changed();
  }

  freeZoomBy(factor: number) {
    this.enterFreeCamera();
    this.freeDelta.zoom *= factor;
    this.changed();
  }

  /** Returns and resets the accumulated free-camera gesture deltas for this frame. */
  consumeFreeDelta() {
    const { panX, panY, turn, tilt, zoom } = this.freeDelta;
    this.freeDelta.panX = this.freeDelta.panY = this.freeDelta.turn = this.freeDelta.tilt = 0;
    this.freeDelta.zoom = 1;
    return { panX, panY, turn, tilt, zoom };
  }

  /** Subscribes UI (the single recenter button) to free-camera enter/exit transitions without per-frame renders. */
  onFreeCameraChange(listener: (active: boolean) => void) {
    this.freeListeners.add(listener);
    return () => void this.freeListeners.delete(listener);
  }

  resetView() {
    this.turn = 0;
    this.zoom = 1;
    this.pan.x = this.pan.y = 0;
    this.exitFreeCamera();
    this.changed();
  }

  setPointerHover(pos: { x: number; y: number } | null) {
    if (this.pointerHover === null && pos === null) return;
    this.pointerHover = pos;
    this.changed();
  }

  tap(x: number, y: number) {
    this.pointerTap = { x, y, seq: ++this.tapSeq };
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
