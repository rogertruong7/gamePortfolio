import { useRef } from "react";

// Touch controls for Block Drop, on the well itself rather than buttons:
// - drag sideways and the piece follows the finger, a column at a time
// - drag down and hold, and it soft drops for as long as the finger stays down
// - flick down, and it drops all the way
// - swipe up, and it's held
// - tap, and it turns
// Each drag sticks to the way it first went, so moving sideways can't also drop the piece.

// How far, in screen pixels, a finger moves before it counts as a drag rather than a tap
const DRAG_START_PX = 10;
// How long a touch can last and still be a tap
const TAP_MS = 250;
// How fast a drag has to be going as it ends to count as a flick, in screen pixels a millisecond
const FLICK_SPEED = 0.6;
// How far a flick down or a swipe up has to go, in screen pixels
const FLICK_PX = 30;
// The speed is measured over the last this many milliseconds of the drag
const SPEED_WINDOW_MS = 80;

// cellPx(): how many screen pixels one column of the well takes up right now.
// actions: { shift(dir), setDown(on), drop(), hold(), turn() }, used only while playing says so.
export function useDragControls(cellPx, actions, playing) {
  const drag = useRef(null);

  const end = () => {
    if (drag.current?.axis === "down") actions.setDown(false);
    drag.current = null;
  };

  const onPointerDown = (event) => {
    // A mouse has the keys, and only touch and pens drag
    if (event.pointerType === "mouse" || !playing) return;
    event.preventDefault();
    // Keeps the drag coming here if the finger slides off the well. It's only a nicety, so a
    // browser refusing it mustn't stop the drag.
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // The drag still works while the finger stays over the well
    }
    drag.current = {
      id: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startAt: event.timeStamp,
      axis: null,
      columns: 0,
      trail: [{ x: event.clientX, y: event.clientY, at: event.timeStamp }],
    };
  };

  const onPointerMove = (event) => {
    const d = drag.current;
    if (!d || event.pointerId !== d.id || !playing) return;
    const dx = event.clientX - d.startX;
    const dy = event.clientY - d.startY;
    d.trail.push({ x: event.clientX, y: event.clientY, at: event.timeStamp });
    while (d.trail.length > 2 && event.timeStamp - d.trail[0].at > SPEED_WINDOW_MS) d.trail.shift();

    if (!d.axis && Math.hypot(dx, dy) >= DRAG_START_PX) {
      d.axis = Math.abs(dx) >= Math.abs(dy) ? "side" : dy > 0 ? "down" : "up";
      if (d.axis === "down") actions.setDown(true);
    }
    if (d.axis === "side") {
      // The piece keeps up with the finger, however many columns it's moved since the last event
      const columns = Math.trunc(dx / cellPx());
      while (d.columns < columns) {
        actions.shift(1);
        d.columns += 1;
      }
      while (d.columns > columns) {
        actions.shift(-1);
        d.columns -= 1;
      }
    }
  };

  const onPointerUp = (event) => {
    const d = drag.current;
    if (!d || event.pointerId !== d.id) return;
    if (playing) {
      const first = d.trail[0];
      const ms = Math.max(1, event.timeStamp - first.at);
      const speedY = (event.clientY - first.y) / ms;
      const dy = event.clientY - d.startY;
      if (!d.axis && event.timeStamp - d.startAt <= TAP_MS) actions.turn();
      else if (d.axis === "down" && dy >= FLICK_PX && speedY >= FLICK_SPEED) actions.drop();
      else if (d.axis === "up" && -dy >= FLICK_PX) actions.hold();
    }
    end();
  };

  return {
    onPointerDown,
    onPointerMove,
    onPointerUp,
    onPointerCancel: end,
    // Stops a long press opening the browser's menu
    onContextMenu: (event) => event.preventDefault(),
    cancel: end,
  };
}
