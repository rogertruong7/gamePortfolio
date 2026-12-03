import React, { useEffect, useRef, useState } from "react";
import { PerspectiveCamera } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { facingYaw, turnTowardsAngle } from "./movement/angles.js";
import { bendCameraToReflection } from "./lake/lake";

const CAMERA_OFFSET = new THREE.Vector3(140, 90, 140);
const CAMERA_ROTATION_SPEED = 0.0012;
// How close the camera comes during an emote, as a fraction of its usual distance
const EMOTE_ZOOM = 0.7;

// When nobody's touched anything, including the cursor, the camera drifts back to its centred
// angle, looking in from the front corner, and slowly sways from side to side around that
const IDLE_AFTER_SECONDS = 8;
const IDLE_SWAY_RANGE = 0.42;
const IDLE_SWAY_SPEED = 0.22;
const IDLE_RETURN_SECONDS = 4;
const REDUCED_MOTION = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// First person: the camera sits at the character's eyes, measured from the feet (the head bone is
// about 9.6 up), and turns with the mouse while the pointer is locked to the game (MainGame.jsx).
// The character is hidden meanwhile, so the view isn't from inside its head.
const EYE_HEIGHT = 10;
const LOOK_SPEED = 0.0012;
const MAX_PITCH = 1.2;
// How quickly the camera moves to the eyes and back out again
const FIRST_PERSON_GLIDE = 0.25;

const _rotationQuat = new THREE.Quaternion();
const _euler = new THREE.Euler(0, 0, 0, "YXZ");
const _cameraOffset = new THREE.Vector3();
const _targetPos = new THREE.Vector3();
const _lookAt = new THREE.Vector3();
const _gaze = new THREE.Vector3();

// firstPerson puts the camera at the character's eyes, except while the pond is moving the camera
// itself. gazeRef is where that view looks (createGaze in movement/angles.js), shared with the
// character so that it faces the same way.
const MainCamera = React.forwardRef((props, ref) => {
  const { playerPos, resetAngleRef, lakeRef, emoteRef, firstPerson, characterRef, gazeRef } = props;
  const [aspect, setAspect] = useState(window.innerWidth / window.innerHeight);
  const rotationRef = useRef(new THREE.Vector2(0, 0));
  const isDraggingRef = useRef(false);
  const previousMousePosition = useRef({ x: 0, y: 0 });
  const lastPlayerPos = useRef(playerPos.clone());
  const cursorMoved = useRef(false);
  const idle = useRef({ seconds: 0, swayTime: 0, returned: 0 });

  useEffect(() => {
    // PlayerShadow draws on this layer, which keeps it out of the water's reflection
    ref.current.layers.enable(1);
  }, [ref]);

  useEffect(() => {
    const handleResize = () => {
      setAspect(window.innerWidth / window.innerHeight);
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  useEffect(() => {
    const onMouseDown = (event) => {
      isDraggingRef.current = true;
      previousMousePosition.current = { x: event.clientX, y: event.clientY };
    };

    const onMouseUp = () => {
      isDraggingRef.current = false;
    };

    const onMouseLeave = () => {
      isDraggingRef.current = false;
    };

    const onMouseMove = (event) => {
      // Looking through the character's eyes, the mouse turns the view as it moves. It's how far
      // it moved that counts, not where it is, as the pointer is usually locked in place.
      if (gazeRef.current.on) {
        const gaze = gazeRef.current;
        // The mouse is picking from a menu (the emote wheel), so it leaves the view alone
        if (gaze.paused) return;
        // While sitting or walking through a door the character turns itself, and the view goes
        // with it, so only looking up and down is left to the mouse
        if (gaze.steering) gaze.yaw -= event.movementX * LOOK_SPEED;
        gaze.pitch = THREE.MathUtils.clamp(
          gaze.pitch - event.movementY * LOOK_SPEED,
          -MAX_PITCH,
          MAX_PITCH
        );
        return;
      }

      const lake = lakeRef.current;
      // The picture is upside down, so the camera turns the other way to follow the mouse
      const direction = lake.flipped ? -1 : 1;
      const deltaX = (event.clientX - previousMousePosition.current.x) * direction;
      const deltaY = (event.clientY - previousMousePosition.current.y) * direction;
      const rot = rotationRef.current;
      previousMousePosition.current = { x: event.clientX, y: event.clientY };
      if (lake.phase !== "none") return;

      if (isDraggingRef.current) {
        rot.x = Math.max(
          -Math.PI / 2,
          Math.min(Math.PI / 2, rot.x - deltaY * CAMERA_ROTATION_SPEED)
        );
        rot.y -= deltaX * CAMERA_ROTATION_SPEED;
      } else {
        rot.x -= deltaY * 0.00005;
        rot.y -= deltaX * 0.00005;
      }
    };

    const canvas = document.getElementById("gameCanvas");
    canvas.addEventListener("mousedown", onMouseDown);
    canvas.addEventListener("mouseup", onMouseUp);
    canvas.addEventListener("mouseleave", onMouseLeave);
    canvas.addEventListener("mousemove", onMouseMove);

    return () => {
      canvas.removeEventListener("mousedown", onMouseDown);
      canvas.removeEventListener("mouseup", onMouseUp);
      canvas.removeEventListener("mouseleave", onMouseLeave);
      canvas.removeEventListener("mousemove", onMouseMove);
    };
  }, [lakeRef, gazeRef]);

  useEffect(() => {
    // On the window, so the cursor counts when it's over the buttons too
    const onCursorMove = () => {
      cursorMoved.current = true;
    };
    window.addEventListener("mousemove", onCursorMove);
    return () => window.removeEventListener("mousemove", onCursorMove);
  }, []);

  useFrame((_, delta) => {
    if (!ref.current) return;
    const camera = ref.current;
    const rot = rotationRef.current;
    const state = idle.current;

    if (resetAngleRef.current) {
      resetAngleRef.current = false;
      rot.set(0, 0);
      state.seconds = 0;
      state.swayTime = 0;
      state.returned = 0;
      // Looks out the way the character faces again
      gazeRef.current.on = false;
    }

    const lake = lakeRef.current;
    const character = characterRef.current;
    const gaze = gazeRef.current;
    const lookingOut = firstPerson && character && lake.phase === "none" && !lake.flipped;
    if (character) character.visible = !lookingOut;    if (lookingOut) {
      // Starts out looking the way the character faces
      if (!gaze.on) {
        gaze.on = true;
        gaze.yaw = facingYaw(character);
        gaze.pitch = -0.08;
      }
      // The character faces where the view looks (Character.jsx), unless something else is
      // turning it, when the view looks where it faces
      if (!gaze.steering) gaze.yaw = facingYaw(character);
      lastPlayerPos.current.copy(playerPos);
      cursorMoved.current = false;

      _targetPos.set(playerPos.x, playerPos.y + EYE_HEIGHT, playerPos.z);
      camera.position.lerp(_targetPos, FIRST_PERSON_GLIDE);
      const level = Math.cos(gaze.pitch);
      _gaze.set(Math.sin(gaze.yaw) * level, Math.sin(gaze.pitch), Math.cos(gaze.yaw) * level);
      _lookAt.copy(camera.position).add(_gaze);
      camera.lookAt(_lookAt);
      return;
    }
    gaze.on = false;

    // Where the camera is really looking, part way from where it was left to the swaying angle
    const blend = THREE.MathUtils.smoothstep(state.returned, 0, 1);
    const sway = Math.sin(state.swayTime * IDLE_SWAY_SPEED) * IDLE_SWAY_RANGE;
    const shownX = rot.x * (1 - blend);
    const shownY = turnTowardsAngle(rot.y, sway, blend);

    const playerMoved = lastPlayerPos.current.distanceToSquared(playerPos) > 0.0001;
    lastPlayerPos.current.copy(playerPos);

    const active =
      playerMoved || isDraggingRef.current || cursorMoved.current || lake.reflection > 0;
    cursorMoved.current = false;

    if (active) {
      // Stop right where the sway has got to, so the view doesn't jump
      rot.set(shownX, shownY);
      state.seconds = 0;
      state.swayTime = 0;
      state.returned = 0;
    } else if (!REDUCED_MOTION) {
      state.seconds += delta;
      if (state.seconds > IDLE_AFTER_SECONDS) {
        state.swayTime += delta;
        state.returned = Math.min(1, state.returned + delta / IDLE_RETURN_SECONDS);
      }
    }

    _euler.set(shownX, shownY, 0);
    _rotationQuat.setFromEuler(_euler);

    _cameraOffset.copy(CAMERA_OFFSET);
    _cameraOffset.applyQuaternion(_rotationQuat);
    // The camera always glides towards where it should be, so this eases in and out by itself
    if (emoteRef.current.emote) _cameraOffset.multiplyScalar(EMOTE_ZOOM);
    if (_cameraOffset.y < 10) _cameraOffset.y = 10;

    _targetPos.copy(playerPos).add(_cameraOffset);
    _lookAt.copy(playerPos);
    bendCameraToReflection(lake, _targetPos, _lookAt, playerPos);
    camera.position.lerp(_targetPos, 0.1);
    camera.lookAt(_lookAt);
    camera.rotateZ(lake.roll);
  });

  return (
    <PerspectiveCamera
      makeDefault
      ref={ref}
      position={CAMERA_OFFSET}
      fov={60}
      aspect={aspect}
      near={1}
      far={2400}
    />
  );
});

export default MainCamera;
