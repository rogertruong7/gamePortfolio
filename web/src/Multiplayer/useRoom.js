import { useCallback, useEffect, useRef, useState } from "react";
import { joinRoom } from "./room.js";
import { watchIdle } from "./idle.js";

// Someone who hasn't touched anything for this long leaves the town, so their place goes to
// someone who's there. They join again as soon as they move, click or press a key.
export const IDLE_MS = 10 * 60 * 1000;
const NO_PEERS = [];

// Joins a lobby of the town once enabled and stays until the page goes. localState is where the character
// writes its own position for the room to send, and roomRef.current.peers is where everyone
// else's arrives.
// code is the room's code, or null for the main town (roomCode.js). A new code joins that room.
export function useRoom(look, name, enabled, code = null) {
  const localState = useRef({ ready: false });
  const roomRef = useRef(null);
  const lookRef = useRef(look);
  const nameRef = useRef(name);
  const [room, setRoom] = useState({
    status: "connecting",
    lobby: 1,
    code: null,
    count: 0,
    peers: [],
    messages: [],
    name: "",
  });
  // The room leaves on pagehide, so a page brought back from the back/forward cache joins again
  const [visit, setVisit] = useState(0);
  const [idle, setIdle] = useState(false);

  useEffect(() => {
    if (!enabled) return undefined;
    return watchIdle({
      target: window,
      timeoutMs: IDLE_MS,
      onIdle: () => setIdle(true),
      onActive: () => setIdle(false),
    });
  }, [enabled]);

  useEffect(() => {
    const onPageShow = (event) => {
      if (event.persisted) setVisit((current) => current + 1);
    };
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  }, []);

  useEffect(() => {
    if (!enabled || idle) return undefined;
    const handle = joinRoom({
      look: lookRef.current,
      name: nameRef.current,
      code,
      localState,
      onChange: setRoom,
    });
    roomRef.current = handle;
    return () => {
      handle.leave();
      roomRef.current = null;
    };
  }, [enabled, idle, visit, code]);

  useEffect(() => {
    lookRef.current = look;
    roomRef.current?.setLook(look);
  }, [look]);

  useEffect(() => {
    nameRef.current = name;
    roomRef.current?.setName(name);
  }, [name]);

  const say = useCallback((text) => roomRef.current?.say(text) ?? false, []);

  // While idle the room has been left, so nobody else is shown as here
  const shown = idle ? { ...room, status: "idle", count: 0, peers: NO_PEERS } : room;

  return { ...shown, say, localState, roomRef };
}
