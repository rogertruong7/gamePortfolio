// The character model faces along (sin, cos) of its rotation plus a quarter turn (Character.jsx).
// These turn that into the yaw of a view looking the same way, and back.
export const facingYaw = (character) => character.rotation.y + Math.PI / 2;
export const rotationForYaw = (yaw) => yaw - Math.PI / 2;

// Where the first person view looks (MainCamera.jsx). on is whether it's being looked through,
// steering whether the character is free to face where it looks, rather than being turned by
// sitting down or walking through a door, and paused whether the mouse has been freed to pick
// from a menu, so it doesn't turn the view.
export const createGaze = () => ({ on: false, yaw: 0, pitch: 0, steering: true, paused: false });

// Turns from one angle towards another by the short way round, however many times the first has
// wound around. Amount goes from 0, still at the first angle, to 1, facing the same way as the second.
export function turnTowardsAngle(from, to, amount) {
  const fullTurn = Math.PI * 2;
  const difference = to - from;
  const shortest = difference - fullTurn * Math.round(difference / fullTurn);
  return from + shortest * amount;
}
