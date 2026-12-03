import { useCallback, useRef, useEffect, useState } from "react";
import { Canvas, useThree } from "@react-three/fiber";
import * as THREE from "three";

import Backdrop from "./scenery/Backdrop.jsx";
import Lights from "./scenery/Lights.jsx";
import MainCamera from "./MainCamera.jsx";
import Character from "./players/Character.jsx";
import PlayerShadow from "./players/PlayerShadow.jsx";
import RemotePlayers from "./players/RemotePlayers.jsx";
import ChatBubble from "./players/ChatBubble.jsx";
import { latestSaid } from "../Multiplayer/chat.js";
import Floor from "./scenery/Floor.jsx";
import Island from "./scenery/Island.jsx";
import Buildings from "./scenery/Buildings.jsx";
import Text from "./scenery/Text.jsx";
import Details from "./scenery/Details.jsx";
import DarkSpot from "./scenery/Darkspot.jsx";
import Doorway from "./Doorway.jsx";
import UnderwaterFilter from "./lake/UnderwaterFilter.jsx";
import SuperSaiyan from "./players/SuperSaiyan.jsx";
import SitPrompt from "../UserInterface/SitPrompt.jsx";
import LakePrompt from "../UserInterface/LakePrompt.jsx";
import SansFight from "../UserInterface/SansFight.jsx";
import { useAudio } from "../Audio/AudioContext.jsx";
import ReflectionDialog from "../UserInterface/ReflectionDialog.jsx";
import EmoteButton from "../UserInterface/EmoteButton.jsx";
import ViewButton from "../UserInterface/ViewButton.jsx";
import FirstPersonHud from "../UserInterface/FirstPersonHud.jsx";import { createGaze } from "./movement/angles.js";
import BenchGames from "../BenchGames/BenchGames.jsx";
import { benches, labels } from "./Static.jsx";
import { createSitState, startSitting, startStanding } from "./benches/sitting.js";
import { seatAlong } from "./benches/benchSeats.js";
import { startWalkingIn, startWalkingOut } from "./movement/doorWalk.js";
import { FLOOR_Y, POND_MIDDLE } from "./lake/pondShape.js";
import { EMOTES, createEmoteState, startEmote, stopEmote } from "./players/emotes.js";
import { createJumpState, requestJump } from "./movement/jumping.js";
import { isModalOpen } from "../Helpers/modal.js";
import {
  createLakeState,
  endFight,
  isJumping,
  resetLake,
  startJump,
  startReflection,
  stopReflection,
} from "./lake/lake.js";

// How often to look for someone sat on the same bench, and how long they can drop out of sight
// (a late message, say) before they count as gone
const PARTNER_CHECK_MS = 250;
const PARTNER_GRACE_MS = 2000;

let startPosition = [93, -8, -134];
let startVector = new THREE.Vector3(...startPosition);
// PlayerShadow needs the stencil buffer, which three.js leaves off by default
const RENDERER_OPTIONS = { stencil: true };
const MOVEMENT_KEYS = new Set([
  "w",
  "a",
  "s",
  "d",
  "arrowup",
  "arrowleft",
  "arrowdown",
  "arrowright",
]);

function ResizeHandler() {
  // gl is renderer
  const { gl } = useThree();
  useEffect(() => {
    const handleResize = () => {
      gl.setSize(window.innerWidth, window.innerHeight);
    };

    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [gl]);

  return null;
}

function MainGame({
  setLoading,
  setEnterPopupVisible,
  setProjectButton,
  setAboutButton,
  setExperiencesButton,
  setSkillsButton,
  setTwoOptionsButton,
  reseted,
  setReseted,
  setProgress,
  setIsMoving,
  setIsWading,
  setIsPlunging,
  setIsFighting,
  showHud,
  currentScene,
  enteringScene,
  setEnteringScene,
  onEntered,
  nextStop,
  clearNextStop,
  look,
  netStateRef,
  roomPeers,
  roomRef,
  chatMessages,
  games,
  onArcade,
}) {
  const characterRef = useRef();
  const cameraRef = useRef();
  const floorRef = useRef();
  const sitRef = useRef(createSitState());
  const doorWalkRef = useRef(null);
  // Picked at the end of About Me, for when the walk back out of it is over
  const nextStopRef = useRef(nextStop);
  nextStopRef.current = nextStop;
  // The spot in the pond the character is walking to, to jump in and find Roger
  const lakeTripRef = useRef(null);
  const lakeRef = useRef(createLakeState());
  const emoteRef = useRef(createEmoteState());
  const jumpRef = useRef(createJumpState());
  const resetCameraAngleRef = useRef(false);
  const [walkingOut, setWalkingOut] = useState(false);
  // Looking out through the character's eyes rather than at it (MainCamera.jsx). The mouse is
  // locked to the game meanwhile, so moving it turns the view, and Esc leaves. Where the browser
  // won't lock it, the view still follows the mouse as it moves.
  const [firstPerson, setFirstPerson] = useState(false);
  const gazeRef = useRef(createGaze());
  const leaveFirstPerson = useCallback(() => {
    setFirstPerson(false);
    gazeRef.current.paused = false;
    if (document.pointerLockElement) document.exitPointerLock();
  }, []);
  const toggleFirstPerson = useCallback(() => {
    if (firstPerson) {
      leaveFirstPerson();
      return;
    }
    setFirstPerson(true);
    gazeRef.current.paused = false;
    Promise.resolve(document.getElementById("gameCanvas").requestPointerLock()).catch(() => {});
  }, [firstPerson, leaveFirstPerson]);

  useEffect(() => {
    if (!firstPerson) return undefined;
    const canvas = document.getElementById("gameCanvas");
    let locked = false;
    // Esc lets go of a locked mouse without the page hearing the key, so losing the lock is what
    // says to leave. Freeing it to pick an emote doesn't count.
    const onLockChange = () => {
      if (document.pointerLockElement) locked = true;
      else if (locked && !gazeRef.current.paused) setFirstPerson(false);
    };
    // With the emote wheel open, Esc just closes the wheel
    const onKeyDown = (event) => {
      if (event.key === "Escape" && !gazeRef.current.paused) leaveFirstPerson();
    };
    // A click on the town takes the mouse back if it's been freed
    const onMouseDown = () => {
      if (!document.pointerLockElement && !gazeRef.current.paused) {
        Promise.resolve(canvas.requestPointerLock()).catch(() => {});
      }
    };
    document.addEventListener("pointerlockchange", onLockChange);
    window.addEventListener("keydown", onKeyDown);
    canvas.addEventListener("mousedown", onMouseDown);
    return () => {
      document.removeEventListener("pointerlockchange", onLockChange);
      window.removeEventListener("keydown", onKeyDown);
      canvas.removeEventListener("mousedown", onMouseDown);
    };
  }, [firstPerson, leaveFirstPerson]);

  // In first person, opening the emote wheel frees the mouse to pick from it and stops it turning
  // the view. Closing it takes the mouse back, which works after a click on an emote; after Esc,
  // a click on the town does it.
  const onEmoteWheel = useCallback(
    (open) => {
      if (!firstPerson) return;
      gazeRef.current.paused = open;
      if (open) {
        if (document.pointerLockElement) document.exitPointerLock();
        return;
      }
      Promise.resolve(document.getElementById("gameCanvas").requestPointerLock()).catch(() => {});
    },
    [firstPerson]
  );

  const [sitPhase, setSitPhase] = useState("none");
  const [nearBench, setNearBench] = useState(null);
  // Whoever else is sat on this player's bench, for playing games with (BenchGames)
  const [benchPartner, setBenchPartner] = useState(null);
  const [inWater, setInWater] = useState(false);
  const [lakePhase, setLakePhase] = useState("none");
  const [flipped, setFlipped] = useState(false);
  const [fightOpen, setFightOpen] = useState(false);
  const [beatSans, setBeatSans] = useState(false);

  // The pond moves the camera on its own, so it leaves first person
  useEffect(() => {
    if (lakePhase !== "none") leaveFirstPerson();
  }, [lakePhase, leaveFirstPerson]);

  // First person carries on through a building. From the walk to the door until the character is
  // back in the town, the mouse is freed for the building's pages and leaves the view alone, and
  // the view follows the character through the door. Back outside it takes the mouse again, or a
  // click on the town does where the browser wants one first.
  const inBuilding = currentScene !== 0 || enteringScene !== null;
  useEffect(() => {
    if (!firstPerson) return;
    gazeRef.current.paused = inBuilding;
    if (inBuilding) {
      if (document.pointerLockElement) document.exitPointerLock();
      return;
    }
    Promise.resolve(document.getElementById("gameCanvas").requestPointerLock()).catch(() => {});
  }, [firstPerson, inBuilding]);
  // The town stops drawing while the fight fills the screen, so the two don't compete for frames
  const [fightCovers, setFightCovers] = useState(false);
  const { muted } = useAudio();
  const [playerPos, setPlayerPos] = useState(startVector);
  const [clickMoving, setClickMoving] = useState(false);
  const [darkSpot, setDarkspot] = useState(false);
  const [darkSpotPos, setDarkspotPos] = useState("");
  const [keys, setKeys] = useState({});
  const [targetPosition, setTargetPosition] = useState(
    new THREE.Vector3(...startPosition)
  );

  function onWindowBlur() {
    setKeys({}); // Clear all keys
  }

  function sitDown() {
    setDarkspot(false);
    setClickMoving(false);
    // Takes the free end if someone's already there, and they scoot over to the other
    const room = roomRef.current;
    const along =
      seatAlong(
        { id: room?.id ?? "me", bench: benches.indexOf(nearBench), since: Date.now() },
        room ? room.benchClaims() : []
      ) ?? 0;
    startSitting(sitRef.current, nearBench, targetPosition, characterRef.current.position, along);
  }

  function standUp() {
    startStanding(sitRef.current);
  }

  useEffect(() => {
    if (sitPhase !== "seated") {
      setBenchPartner(null);
      return undefined;
    }
    let lastSeen = 0;
    const check = () => {
      const room = roomRef.current;
      const found = room ? room.benchPartner(benches.indexOf(sitRef.current.bench)) : null;
      const now = performance.now();
      if (found) lastSeen = now;
      setBenchPartner((previous) => {
        if (!found) return previous && now - lastSeen < PARTNER_GRACE_MS ? previous : null;
        const same = previous && previous.id === found.id && previous.name === found.name;
        return same ? previous : found;
      });
    };
    check();
    const timer = setInterval(check, PARTNER_CHECK_MS);
    return () => clearInterval(timer);
  }, [sitPhase, roomRef]);

  // A key held down from before would otherwise call the view straight off again
  function stopWalking() {
    setDarkspot(false);
    setClickMoving(false);
    setKeys({});
  }

  function viewReflection() {
    stopWalking();
    startReflection(lakeRef.current, characterRef.current, cameraRef.current);
  }

  function jumpIntoLake() {
    stopWalking();
    if (!lakeRef.current.flipped) setFightOpen(true);
    startJump(lakeRef.current, characterRef.current);
  }

  const closeReflection = useCallback(() => stopReflection(lakeRef.current), []);
  const onFightCovered = useCallback(() => setFightCovers(true), []);
  const onFightEnd = useCallback(() => setFightCovers(false), []);
  const onFightClosed = useCallback((outcome) => {
    setFightOpen(false);
    if (outcome === "won") setBeatSans(true);
    // Every way out jumps back out of the pond. Even when the fight never loaded, the player has
    // been looking at it loading, so they aren't left in the upside-down town.
    endFight(lakeRef.current, characterRef.current, true);
  }, []);

  function playEmote(emote) {
    if (sitRef.current.phase !== "none" || doorWalkRef.current) return;
    if (lakeRef.current.phase !== "none") return;
    setDarkspot(false);
    setClickMoving(false);
    setKeys({});
    startEmote(emoteRef.current, emote);
  }

  function onKeyDown(event) {
    if (currentScene !== 0) return;
    // macOS sends no keyup for a letter released while Cmd is held, so a shortcut
    // has to drop every key or the character would keep walking afterwards.
    if (event.metaKey || event.ctrlKey || event.altKey) {
      setKeys({});
      return;
    }
    if (event.code === "Space") {
      if (isModalOpen()) return;
      // Otherwise the page scrolls, or a focused button gets pressed
      event.preventDefault();
      if (!event.repeat) requestJump(jumpRef.current);
      return;
    }
    const key = event.key.toLowerCase();
    if (!MOVEMENT_KEYS.has(key)) return;
    if (event.repeat && lakeRef.current.phase !== "none") return;
    setKeys((prevKeys) => ({ ...prevKeys, [key]: true }));
  }

  function onKeyUp(event) {
    const key = event.key.toLowerCase();
    if (!MOVEMENT_KEYS.has(key)) return;
    setKeys((prevKeys) => ({ ...prevKeys, [key]: false }));
  }

  useEffect(() => {
    window.addEventListener("blur", onWindowBlur);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("blur", onWindowBlur);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [currentScene]);

  useEffect(() => {
    if (currentScene !== 0) {
      setKeys({});
      setClickMoving(false);
      setDarkspot(false);
    }
  }, [currentScene]);

  useEffect(() => {
    if (reseted === true) {
      // console.log("resetting");
      setDarkspot(false);
      setClickMoving(false);
      sitRef.current.phase = "none";
      resetLake(lakeRef.current);
      stopEmote(emoteRef.current);
      doorWalkRef.current = null;
      lakeTripRef.current = null;
      clearNextStop();
      setWalkingOut(false);
      setEnteringScene(null);
      resetCameraAngleRef.current = true;
      characterRef.current.position.copy(startVector);
      characterRef.current.rotation.y = -Math.PI / 4;
      setKeys({});
      waveHello();
    }
    setReseted(false);
  }, [reseted]);

  // The character turns to the camera and waves as it appears, once the town has loaded and after
  // a reset puts it back at the start
  function waveHello() {
    startEmote(emoteRef.current, EMOTES.find(({ id }) => id === "wave"));
  }

  useEffect(() => {
    if (showHud) waveHello();
  }, [showHud]);

  useEffect(() => {
    if (enteringScene === null) return;
    // Going straight on from another building has started this walk already
    const walk = doorWalkRef.current;
    if (walk && !walk.leaving && walk.scene === enteringScene) return;
    doorWalkRef.current = startWalkingIn(enteringScene, characterRef.current.position);
  }, [enteringScene]);

  // It waits inside the building while the page is open, then walks back out
  useEffect(() => {
    const walk = doorWalkRef.current;
    if (currentScene === 0 && walk?.finished) {
      doorWalkRef.current = startWalkingOut(walk.scene, characterRef.current);
      setWalkingOut(true);
    }
  }, [currentScene]);

  function onDoorWalkDone(walk) {
    if (walk.leaving) {
      doorWalkRef.current = null;
      setWalkingOut(false);
      const stop = nextStopRef.current;
      if (stop !== null) {
        clearNextStop();
        goOnTo(stop);
      }
    } else {
      walk.finished = true;
      onEntered(walk.scene);
    }
  }

  // Straight from one building to the next, or over to the pond. The next walk starts in this
  // same frame, so the enter popup never gets a frame to show in between.
  function goOnTo(stop) {
    if (stop === "lake") {
      const target = new THREE.Vector3(POND_MIDDLE[0], FLOOR_Y, POND_MIDDLE[1]);
      lakeTripRef.current = target;
      setTargetPosition(target);
      setClickMoving(true);
      return;
    }
    doorWalkRef.current = startWalkingIn(stop, characterRef.current.position);
    setEnteringScene(stop);
  }

  // Once it's waded out to the middle of the pond, it jumps in. Walking off anywhere else on the
  // way calls the trip off.
  useEffect(() => {
    const trip = lakeTripRef.current;
    if (!trip) return;
    if (targetPosition !== trip) {
      lakeTripRef.current = null;
      return;
    }
    if (clickMoving) return;
    lakeTripRef.current = null;
    if (inWater && lakePhase === "none") jumpIntoLake();
  }, [clickMoving, inWater, targetPosition, lakePhase]);

  // Everyone else in the lobby sees the flame too
  useEffect(() => {
    if (netStateRef) netStateRef.current.gold = beatSans;
  }, [beatSans, netStateRef]);

  useEffect(() => {
    setIsPlunging(lakePhase === "sinking");
  }, [lakePhase, setIsPlunging]);

  useEffect(() => {
    // The fight loads during the dive, which keeps its sounds until it's over
    setIsFighting(fightOpen && !isJumping(lakePhase));
  }, [fightOpen, lakePhase, setIsFighting]);

  useEffect(() => {
    const anyKeyActive = Object.values(keys).some((v) => v === true);
    setIsMoving(
      lakePhase === "none" &&
        (clickMoving ||
          anyKeyActive ||
          sitPhase === "approaching" ||
          enteringScene !== null ||
          walkingOut)
    );
  }, [clickMoving, keys, sitPhase, enteringScene, walkingOut, lakePhase, setIsMoving]);

  useEffect(() => {
    setIsWading(inWater);
  }, [inWater, setIsWading]);

  return (
    <>
      <Canvas
        id="gameCanvas"
        shadows={{ type: THREE.PCFShadowMap }}
        dpr={[1, 1.5]}
        gl={RENDERER_OPTIONS}
        frameloop={currentScene === 0 && !fightCovers ? "always" : "never"}
      >
        <ResizeHandler />
        <Backdrop />
        <MainCamera
          ref={cameraRef}
          playerPos={playerPos}
          resetAngleRef={resetCameraAngleRef}
          lakeRef={lakeRef}
          emoteRef={emoteRef}
          firstPerson={firstPerson}
          characterRef={characterRef}
          gazeRef={gazeRef}
        />
        <Lights />
        <Floor
          ref={floorRef}
          setDarkspot={setDarkspot}
          setClickMoving={setClickMoving}
          setDarkspotPos={setDarkspotPos}
          setTargetPosition={setTargetPosition}
          cameraRef={cameraRef}
          lakeRef={lakeRef}
          gazeRef={gazeRef}
        />
        <Island />
        <Buildings setLoading={setLoading} setProgress={setProgress} />
        <Details characterRef={characterRef} lakeRef={lakeRef} />
        <Character
          ref={characterRef}
          position={startPosition}
          cameraRef={cameraRef}
          setPlayerPos={setPlayerPos}
          setDarkspot={setDarkspot}
          setClickMoving={setClickMoving}
          clickMoving={clickMoving}
          targetPosition={targetPosition}
          keys={keys}
          currentScene={currentScene}
          sitRef={sitRef}
          setSitPhase={setSitPhase}
          setNearBench={setNearBench}
          doorWalkRef={doorWalkRef}
          onDoorWalkDone={onDoorWalkDone}
          lakeRef={lakeRef}
          setInWater={setInWater}
          setLakePhase={setLakePhase}
          setFlipped={setFlipped}
          emoteRef={emoteRef}
          jumpRef={jumpRef}
          look={look}
          netStateRef={netStateRef}
          roomRef={roomRef}
          gazeRef={gazeRef}
        />
        <PlayerShadow characterRef={characterRef} lakeRef={lakeRef} look={look} />
        <ChatBubble characterRef={characterRef} message={latestSaid(chatMessages, null)} />
        <RemotePlayers
          peers={roomPeers}
          chatMessages={chatMessages}
          roomRef={roomRef}
          lakeRef={lakeRef}
          localState={netStateRef}
        />
        {beatSans && <SuperSaiyan characterRef={characterRef} />}
        <group visible={!flipped}>
          {labels.map(({ text, position, fontSize, showcaseName }) => (
            <Text
              key={text}
              text={text}
              position={position}
              fontPath="fonts/PixelifySans_Regular.json"
              fontSize={fontSize}
              cameraRef={cameraRef}
              characterRef={characterRef}
              showcaseName={showcaseName}
            />
          ))}
        </group>
        {darkSpot && <DarkSpot darkSpotPos={darkSpotPos} />}

        <Doorway
          characterRef={characterRef}
          doorWalkRef={doorWalkRef}
          lakeRef={lakeRef}
          setEnterPopupVisible={setEnterPopupVisible}
          setProjectButton={setProjectButton}
          setAboutButton={setAboutButton}
          setExperiencesButton={setExperiencesButton}
          setSkillsButton={setSkillsButton}
          setTwoOptionsButton={setTwoOptionsButton}
        />
        {(flipped || isJumping(lakePhase)) && <UnderwaterFilter lakeRef={lakeRef} />}
      </Canvas>
      {sitPhase === "none" && nearBench && <SitPrompt label="Sit down" onPress={sitDown} />}
      {inWater && lakePhase === "none" && (
        <LakePrompt flipped={flipped} onReflect={viewReflection} onJump={jumpIntoLake} />
      )}
      {lakePhase === "reflecting" && <ReflectionDialog onClose={closeReflection} />}
      {fightOpen && (
        <SansFight
          ready={lakePhase === "fighting"}
          muted={muted}
          onCovered={onFightCovered}
          onEnd={onFightEnd}
          onClosed={onFightClosed}
        />
      )}
      {showHud && currentScene === 0 && sitPhase === "none" && (
        <EmoteButton onEmote={playEmote} onWheel={onEmoteWheel} />
      )}
      {showHud && currentScene === 0 && (
        <ViewButton firstPerson={firstPerson} onToggle={toggleFirstPerson} />
      )}
      {firstPerson && !inBuilding && <FirstPersonHud />}
      {sitPhase === "seated" && <SitPrompt label="Stand up" onPress={standUp} />}
      <BenchGames
        games={games}
        partner={benchPartner}
        seated={sitPhase === "seated" && currentScene === 0}
        onArcade={onArcade}
      />
    </>
  );
}

export default MainGame;
