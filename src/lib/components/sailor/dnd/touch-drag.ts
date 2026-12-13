/**
 * Dragging by touch. Native drag and drop doesn't start from a finger, so a list's
 * handle gets these pointer handlers too: the finger picks the row up, the element
 * under it stands in for the drop target, and near the top or bottom of the scrolling
 * area the list scrolls along. A mouse is left to native drag and drop.
 */
export type TouchDrag = {
  /** The finger went down on the handle. */
  start: () => void;
  /** The element under the finger, and where the finger is. */
  over: (el: Element | null, x: number, y: number) => void;
  /** The finger lifted. */
  drop: () => void;
  /** The browser took the touch back, e.g. for a system gesture. */
  cancel: () => void;
};

/** How close to an edge the finger has to be to scroll, and the fastest step per frame. */
const EDGE_PX = 80;
const MAX_STEP_PX = 20;

/**
 * The drag in progress. Kept here rather than per handle: a list re-renders while a row
 * is dragged, which can hand the handle a new set of handlers mid-drag.
 */
let active: {
  pointer: number;
  drag: TouchDrag;
  x: number;
  y: number;
  scroller: Element;
  frame: number;
} | null = null;

function scrollParent(el: Element): Element {
  for (let node = el.parentElement; node; node = node.parentElement) {
    const { overflowY } = getComputedStyle(node);
    if (/(auto|scroll|overlay)/.test(overflowY) && node.scrollHeight > node.clientHeight) {
      return node;
    }
  }
  return document.scrollingElement ?? document.documentElement;
}

/** Pixels to scroll this frame: faster the closer the finger is to the edge. */
function edgeStep(scroller: Element, y: number): number {
  const page = scroller === document.scrollingElement || scroller === document.documentElement;
  const top = page ? 0 : scroller.getBoundingClientRect().top;
  const bottom = page ? window.innerHeight : scroller.getBoundingClientRect().bottom;
  if (y < top + EDGE_PX)
    return -Math.ceil(MAX_STEP_PX * Math.min(1, (top + EDGE_PX - y) / EDGE_PX));
  if (y > bottom - EDGE_PX) {
    return Math.ceil(MAX_STEP_PX * Math.min(1, (y - (bottom - EDGE_PX)) / EDGE_PX));
  }
  return 0;
}

function aim() {
  if (!active) return;
  active.drag.over(document.elementFromPoint(active.x, active.y), active.x, active.y);
}

function tick() {
  if (!active) return;
  active.frame = requestAnimationFrame(tick);
  const step = edgeStep(active.scroller, active.y);
  if (!step) return;
  const before = active.scroller.scrollTop;
  active.scroller.scrollTop += step;
  // The rows moved under a finger that didn't: aim again
  if (active.scroller.scrollTop !== before) aim();
}

function end(e: PointerEvent): TouchDrag | null {
  if (!active || e.pointerId !== active.pointer) return null;
  const { drag, frame } = active;
  cancelAnimationFrame(frame);
  active = null;
  return drag;
}

/** Pointer handlers for a drag handle; spread them on it with `touch-action: none`. */
export function touchHandle(drag: TouchDrag) {
  return {
    onpointerdown(e: PointerEvent) {
      if (e.pointerType === 'mouse' || active) return;
      e.preventDefault();
      const handle = e.currentTarget as Element;
      handle.setPointerCapture(e.pointerId);
      active = {
        pointer: e.pointerId,
        drag,
        x: e.clientX,
        y: e.clientY,
        scroller: scrollParent(handle),
        frame: requestAnimationFrame(tick)
      };
      drag.start();
    },
    onpointermove(e: PointerEvent) {
      if (!active || e.pointerId !== active.pointer) return;
      active.x = e.clientX;
      active.y = e.clientY;
      aim();
    },
    onpointerup(e: PointerEvent) {
      end(e)?.drop();
    },
    onpointercancel(e: PointerEvent) {
      end(e)?.cancel();
    }
  };
}

/** The handlers `touchHandle` adds, so a handle that's also a row's header can leave them out. */
const TOUCH_KEYS = ['onpointerdown', 'onpointermove', 'onpointerup', 'onpointercancel'];

/** Drag attributes without the touch part, for a handle that must still scroll by touch. */
export function withoutTouch(attributes: Record<string, any>): Record<string, any> {
  const rest = Object.fromEntries(
    Object.entries(attributes).filter(([key]) => !TOUCH_KEYS.includes(key))
  );
  if (typeof rest.style === 'string') rest.style = rest.style.replace(/touch-action:[^;]*;?/, '');
  return rest;
}
