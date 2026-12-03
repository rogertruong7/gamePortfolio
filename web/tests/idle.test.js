import assert from "node:assert/strict";
import { test } from "node:test";
import { watchIdle } from "../src/Multiplayer/idle.js";

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function watch(timeoutMs) {
  const target = new EventTarget();
  const calls = [];
  const stop = watchIdle({
    target,
    timeoutMs,
    onIdle: () => calls.push("idle"),
    onActive: () => calls.push("active"),
  });
  return { target, calls, stop };
}

test("going quiet for the timeout counts as idle, once", async () => {
  const { calls, stop } = watch(30);
  await wait(90);
  assert.deepEqual(calls, ["idle"]);
  stop();
});

test("activity after going idle counts as coming back, and the count starts again", async () => {
  const { target, calls, stop } = watch(30);
  await wait(50);
  target.dispatchEvent(new Event("keydown"));
  assert.deepEqual(calls, ["idle", "active"]);
  await wait(50);
  assert.deepEqual(calls, ["idle", "active", "idle"]);
  stop();
});

test("activity before the timeout keeps someone from going idle", async () => {
  // Longer than the one second between restarts, so the activity below restarts the count
  const { target, calls, stop } = watch(1200);
  await wait(1050);
  target.dispatchEvent(new Event("pointermove"));
  await wait(400);
  assert.deepEqual(calls, []);
  stop();
});

test("nothing happens once it's stopped", async () => {
  const { target, calls, stop } = watch(30);
  stop();
  target.dispatchEvent(new Event("keydown"));
  await wait(60);
  assert.deepEqual(calls, []);
});
