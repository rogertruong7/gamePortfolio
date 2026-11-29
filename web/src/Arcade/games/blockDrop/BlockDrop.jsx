import { useCallback, useRef, useState } from "react";
import {
  HEIGHT,
  LOCK_MS,
  SHOWN_NEXT,
  SPRINT_LINES,
  WIDTH,
  cellsOf,
  hardDrop,
  hold,
  landing,
  newGame,
  rotate,
  shift,
  squaresOf,
  tick,
} from "./blockDrop.js";
import {
  useCanvas,
  useFocusOnStart,
  useReducedMotion,
} from "../../../BenchGames/shared/skillCanvas.js";
import { body, ink, inkSoft } from "../../../UserInterface/Modal.jsx";
import { readBestTime, saveBestTime } from "../../best.js";
import { ArcadeCanvas, EndBar, KeyHint, RestartBar, TouchPad } from "../../arcadeParts.jsx";
import { useHoldToRestart, usePauseWhenHidden, useTouchScreen } from "../../arcadeHooks.js";
import { useDragControls } from "./useDragControls.js";

const CELL = 24;
const BOARD_WIDTH = WIDTH * CELL;
// The held piece sits to the left of the well, and what's next and the clock to the right
const HOLD_WIDTH = 84;
const BOARD_X = HOLD_WIDTH;
const HOLD_X = 8;
const PANEL_X = BOARD_X + BOARD_WIDTH + 14;
const VIEW = { width: BOARD_X + BOARD_WIDTH + 124, height: HEIGHT * CELL };
const MINI = 14;
// Holding left or right moves once, waits this long, then keeps going every REPEAT_MS
const SHIFT_DELAY_MS = 170;
const REPEAT_MS = 45;
const BEST_KEY = "blockdrop";
// How long the all clear shows over the well
const ALL_CLEAR_MS = 1400;
// A buzz for each line clear on phones that can, longer the more rows went, and a pattern for an
// all clear
const BUZZ_MS = [0, 25, 35, 45, 70];
const ALL_CLEAR_BUZZ = [60, 50, 60, 50, 120];

function buzz(pattern) {
  if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
    navigator.vibrate(pattern);
  }
}

// Colours from the town: sky, lantern gold, blossom, moss, crimson, ink and lantern orange
const COLOURS = {
  I: "#5DB8E0",
  O: "#F2C14E",
  T: "#E58FB0",
  S: "#7FB069",
  Z: "#C2334F",
  J: "#3A55A4",
  L: "#EE7B30",
};

function drawSquare(context, x, y, size, colour) {
  context.fillStyle = colour;
  context.fillRect(x, y, size, size);
  // A lighter top edge and a darker bottom, so each square reads as a block
  context.fillStyle = "rgba(255, 255, 255, 0.35)";
  context.fillRect(x, y, size, size * 0.18);
  context.fillStyle = "rgba(0, 0, 0, 0.18)";
  context.fillRect(x, y + size * 0.82, size, size * 0.18);
  context.strokeStyle = "rgba(20, 35, 90, 0.55)";
  context.lineWidth = 1;
  context.strokeRect(x + 0.5, y + 0.5, size - 1, size - 1);
}

// A piece on its own, centred in a box, for the held and coming-up pieces
function drawMini(context, type, centreX, centreY, faded) {
  const cells = cellsOf(type, 0);
  const xs = cells.map(([x]) => x);
  const ys = cells.map(([, y]) => y);
  const across = (Math.max(...xs) - Math.min(...xs) + 1) * MINI;
  const down = (Math.max(...ys) - Math.min(...ys) + 1) * MINI;
  context.globalAlpha = faded ? 0.35 : 1;
  for (const [x, y] of cells) {
    drawSquare(
      context,
      centreX - across / 2 + (x - Math.min(...xs)) * MINI,
      centreY - down / 2 + (y - Math.min(...ys)) * MINI,
      MINI,
      COLOURS[type]
    );
  }
  context.globalAlpha = 1;
}

// Milliseconds as minutes, seconds and hundredths, like 1:05.42
function formatTime(ms) {
  const hundredths = Math.floor(ms / 10);
  const minutes = Math.floor(hundredths / 6000);
  const seconds = Math.floor((hundredths % 6000) / 100);
  const rest = hundredths % 100;
  return `${minutes}:${String(seconds).padStart(2, "0")}.${String(rest).padStart(2, "0")}`;
}

function drawLabel(context, text, x, y) {
  context.fillStyle = inkSoft;
  context.font = `700 14px ${body}`;
  context.textAlign = "left";
  context.textBaseline = "top";
  context.fillText(text, x, y);
}

function drawNumber(context, value, y) {
  context.fillStyle = ink;
  context.font = `700 20px ${body}`;
  context.textAlign = "left";
  context.textBaseline = "top";
  context.fillText(String(value), PANEL_X, y);
}

// A glow over the well and words that rise and fade, t going from 0 to 1. With less motion
// asked for, the words stay still.
function drawAllClear(context, t, still) {
  const fade = 1 - t;
  context.save();
  context.translate(BOARD_X, 0);
  context.fillStyle = `rgba(242, 193, 78, ${0.35 * fade})`;
  context.fillRect(0, 0, BOARD_WIDTH, VIEW.height);
  if (!still) {
    // A ring spreading out from the middle
    context.strokeStyle = `rgba(242, 193, 78, ${fade})`;
    context.lineWidth = 4;
    context.beginPath();
    context.arc(BOARD_WIDTH / 2, VIEW.height / 2, 20 + t * BOARD_WIDTH, 0, Math.PI * 2);
    context.stroke();
  }
  const rise = still ? 0 : t * 40;
  const grow = still ? 1 : 1 + 0.25 * Math.sin(Math.min(t * 4, 1) * Math.PI);
  context.globalAlpha = Math.min(1, fade * 2);
  context.font = `800 ${Math.round(30 * grow)}px ${body}`;
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.lineWidth = 6;
  context.strokeStyle = "#FFFFFF";
  context.strokeText("All clear!", BOARD_WIDTH / 2, VIEW.height / 2 - rise);
  context.fillStyle = ink;
  context.fillText("All clear!", BOARD_WIDTH / 2, VIEW.height / 2 - rise);
  context.restore();
}

function drawGame(context, game, bestTime) {
  // The held piece, left of the well
  drawLabel(context, "Hold", HOLD_X, 4);
  if (game.hold) drawMini(context, game.hold, HOLD_WIDTH / 2, 46, !game.canHold);

  // The well, drawn from its own corner
  context.save();
  context.translate(BOARD_X, 0);
  context.fillStyle = "#E6F0F6";
  context.fillRect(0, 0, BOARD_WIDTH, VIEW.height);
  context.strokeStyle = "rgba(20, 35, 90, 0.07)";
  context.lineWidth = 1;
  context.beginPath();
  for (let x = 1; x < WIDTH; x += 1) {
    context.moveTo(x * CELL + 0.5, 0);
    context.lineTo(x * CELL + 0.5, VIEW.height);
  }
  for (let y = 1; y < HEIGHT; y += 1) {
    context.moveTo(0, y * CELL + 0.5);
    context.lineTo(BOARD_WIDTH, y * CELL + 0.5);
  }
  context.stroke();

  game.board.forEach((type, i) => {
    if (type)
      drawSquare(context, (i % WIDTH) * CELL, Math.floor(i / WIDTH) * CELL, CELL, COLOURS[type]);
  });

  if (!game.over) {
    // Where it'll land, as an outline
    context.strokeStyle = COLOURS[game.piece.type];
    context.lineWidth = 2;
    for (const [x, y] of squaresOf(landing(game))) {
      if (y >= 0) context.strokeRect(x * CELL + 2, y * CELL + 2, CELL - 4, CELL - 4);
    }
    // A resting piece fades a little as its lock runs down
    context.globalAlpha = 1 - (game.lockMs / LOCK_MS) * 0.35;
    for (const [x, y] of squaresOf(game.piece)) {
      if (y >= 0) drawSquare(context, x * CELL, y * CELL, CELL, COLOURS[game.piece.type]);
    }
    context.globalAlpha = 1;
  }

  context.strokeStyle = ink;
  context.lineWidth = 2;
  context.strokeRect(1, 1, BOARD_WIDTH - 2, VIEW.height - 2);
  context.restore();

  // The panel right of the well
  drawLabel(context, "Next", PANEL_X, 4);
  game.queue
    .slice(0, SHOWN_NEXT)
    .forEach((type, i) => drawMini(context, type, PANEL_X + 46, 44 + i * 52, false));
  drawLabel(context, "Lines", PANEL_X, 236);
  drawNumber(context, `${Math.min(game.lines, SPRINT_LINES)} / ${SPRINT_LINES}`, 254);
  drawLabel(context, "Time", PANEL_X, 286);
  drawNumber(context, formatTime(game.time), 304);
  drawLabel(context, "Best", PANEL_X, 336);
  drawNumber(context, bestTime ? formatTime(bestTime) : "–", 354);
  drawLabel(context, "Level", PANEL_X, 386);
  drawNumber(context, game.level, 404);
}

const BlockDrop = () => {
  const [phase, setPhase] = useState("playing");
  const [bestTime, setBestTime] = useState(() => readBestTime(BEST_KEY));
  const [newBest, setNewBest] = useState(false);
  const touch = useTouchScreen();
  const reduced = useReducedMotion();
  const run = useRef(null);
  const fresh = () => ({
    game: newGame(Math.random),
    last: null,
    down: false,
    sideways: null,
    allClearAt: null,
  });
  if (!run.current) run.current = fresh();

  const finish = useCallback((game) => {
    // Only a finished race has a time worth keeping
    setNewBest(game.won && saveBestTime(BEST_KEY, game.time));
    setBestTime(readBestTime(BEST_KEY));
    setPhase("over");
  }, []);

  // Every new game state comes through here, so line clears buzz and a landing that ends it is
  // caught at once
  const advance = useCallback(
    (next, now) => {
      const r = run.current;
      const before = r.game;
      r.game = next;
      const rows = next.lines - before.lines;
      if (rows > 0) {
        if (next.allClear) {
          r.allClearAt = now;
          buzz(ALL_CLEAR_BUZZ);
        } else {
          buzz(BUZZ_MS[Math.min(rows, BUZZ_MS.length - 1)]);
        }
      }
      if (next.over && !before.over) finish(next);
    },
    [finish]
  );

  const act = useCallback(
    (change) => {
      const r = run.current;
      if (r.game.over) return;
      advance(change(r.game), performance.now());
    },
    [advance]
  );

  const draw = (context, now) => {
    const r = run.current;
    if (phase === "playing" && !r.game.over) {
      const ms = r.last === null ? 0 : Math.min(100, now - r.last);
      r.last = now;
      const side = r.sideways;
      if (side && now >= side.at) {
        r.game = shift(r.game, side.dir);
        side.at = now + REPEAT_MS;
      }
      advance(tick(r.game, ms, r.down, Math.random), now);
    }
    drawGame(context, r.game, bestTime);
    let showing = false;
    if (r.allClearAt !== null) {
      const t = (now - r.allClearAt) / ALL_CLEAR_MS;
      if (t < 1) {
        drawAllClear(context, Math.max(0, t), reduced);
        showing = true;
      } else {
        r.allClearAt = null;
      }
    }
    // Keeps drawing while it plays, and while an all clear is still showing after the last row
    return (phase === "playing" && !r.game.over) || showing;
  };
  const { canvasRef } = useCanvas(VIEW.width, VIEW.height, draw);
  useFocusOnStart(canvasRef);

  const pause = useCallback(() => {
    setPhase((current) => (current === "playing" ? "paused" : current));
    run.current.down = false;
    run.current.sideways = null;
  }, []);
  usePauseWhenHidden(pause);

  const resume = () => {
    run.current.last = null;
    setPhase("playing");
    canvasRef.current?.focus();
  };

  const restart = () => {
    run.current = fresh();
    setNewBest(false);
    resume();
  };
  const holdR = useHoldToRestart(restart);

  const startSideways = (dir) => {
    act((game) => shift(game, dir));
    run.current.sideways = { dir, at: performance.now() + SHIFT_DELAY_MS };
  };
  const stopSideways = (dir) => {
    if (run.current.sideways?.dir === dir) run.current.sideways = null;
  };

  const onKeyDown = (event) => {
    if (holdR.keyDown(event)) return;
    const key = event.key.toLowerCase();
    if (key === "p") {
      event.preventDefault();
      if (phase === "playing") pause();
      else if (phase === "paused") resume();
      return;
    }
    if (phase !== "playing") return;
    const handled = [
      "arrowleft",
      "arrowright",
      "arrowdown",
      "arrowup",
      " ",
      "x",
      "z",
      "c",
      "shift",
      "a",
      "d",
      "s",
      "w",
    ];
    if (!handled.includes(key)) return;
    event.preventDefault();
    if (event.repeat) return;
    if (key === "arrowleft" || key === "a") startSideways(-1);
    if (key === "arrowright" || key === "d") startSideways(1);
    if (key === "arrowdown" || key === "s") run.current.down = true;
    if (key === "arrowup" || key === "x" || key === "w") act((game) => rotate(game, 1));
    if (key === "z") act((game) => rotate(game, -1));
    if (key === " ") act((game) => hardDrop(game, Math.random));
    if (key === "c" || key === "shift") act((game) => hold(game, Math.random));
  };

  const onKeyUp = (event) => {
    if (holdR.keyUp(event)) return;
    const key = event.key.toLowerCase();
    if (key === "arrowleft" || key === "a") stopSideways(-1);
    if (key === "arrowright" || key === "d") stopSideways(1);
    if (key === "arrowdown" || key === "s") run.current.down = false;
  };

  // On a touch screen the well itself is the controls (useDragControls.js), with buttons only for
  // holding and pausing, which are easy to miss as gestures
  const drag = useDragControls(
    () => {
      const width = canvasRef.current?.getBoundingClientRect().width ?? VIEW.width;
      return (width / VIEW.width) * CELL;
    },
    {
      shift: (dir) => act((game) => shift(game, dir)),
      setDown: (on) => {
        run.current.down = on;
      },
      drop: () => act((game) => hardDrop(game, Math.random)),
      hold: () => act((game) => hold(game, Math.random)),
      turn: () => act((game) => rotate(game, 1)),
    },
    phase === "playing"
  );

  const buttons = [
    { label: "Hold", name: "Hold", press: () => act((game) => hold(game, Math.random)) },
    { label: "❚❚", name: "Pause", press: pause },
  ];

  return (
    <>
      <ArcadeCanvas
        ref={canvasRef}
        tabIndex={0}
        aria-label="Block Drop. Clear 40 lines as quickly as you can. Arrow keys move, up turns, space drops, C holds, P pauses, holding R starts again. On a touch screen, drag to move, tap to turn, flick down to drop and swipe up to hold."
        $ratio={VIEW.width / VIEW.height}
        $most={VIEW.width}
        $room={touch ? 300 : 440}
        onKeyDown={onKeyDown}
        onKeyUp={onKeyUp}
        onPointerDown={drag.onPointerDown}
        onPointerMove={drag.onPointerMove}
        onPointerUp={drag.onPointerUp}
        onPointerCancel={drag.onPointerCancel}
        onContextMenu={drag.onContextMenu}
        onBlur={() => {
          run.current.down = false;
          run.current.sideways = null;
          drag.cancel();
          holdR.cancel();
        }}
      />
      {holdR.progress > 0 && <RestartBar progress={holdR.progress} />}
      {holdR.progress === 0 &&
        phase === "playing" &&
        (touch ? (
          <>
            <TouchPad buttons={buttons} />
            <KeyHint>Drag to move · tap to turn · drag down to speed up · flick down to drop · swipe up to hold</KeyHint>
          </>
        ) : (
          <KeyHint>
            ← → move · ↑ or X turns (Z the other way) · ↓ soft drop · Space drops · C holds · P
            pauses · Hold R to start again
          </KeyHint>
        ))}
      {phase === "paused" && <EndBar note="Paused." label="Carry on" onPress={resume} />}
      {phase === "over" && (
        <EndBar
          note={
            run.current.game.won
              ? `${newBest ? "A new best! " : ""}${SPRINT_LINES} lines in ${formatTime(run.current.game.time)}.`
              : `Topped out with ${run.current.game.lines} of ${SPRINT_LINES} lines.`
          }
          onPress={restart}
        />
      )}
    </>
  );
};

export default BlockDrop;
