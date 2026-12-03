import { useLayoutEffect, useRef, useState } from "react";
import styled, { css, keyframes } from "styled-components";
import { bakeChromeFrame } from "./chromeFrameBake.js";
import { glassBackdrop, glassHoverBackdrop } from "./glass.js";

const shimmer = keyframes`
  from {
    background-position: 130% 0, 0 0;
  }
  to {
    background-position: -30% 0, 0 0;
  }
`;

// Goes on the button itself, alongside the ChromeFrame child
export const chromeButton = css`
  font-family: "Pixelify Sans", serif;
  isolation: isolate;
  border: none;
  border-radius: 20px;
  color: #363b47;
  background:
    linear-gradient(
        105deg,
        rgba(190, 198, 212, 0) 28%,
        #bcc4d2 43%,
        #fff 50%,
        #bcc4d2 57%,
        rgba(190, 198, 212, 0) 72%
      )
      no-repeat,
    linear-gradient(rgba(255, 255, 255, 0.82), rgba(238, 241, 246, 0.68));
  background-size: 300% 100%, 100% 100%;
  background-position: 130% 0, 0 0;
  ${glassBackdrop(3, 180)}
  /* A bright rim along the top and a softer glow off the bottom, like light caught in glass */
  box-shadow:
    inset 0 1px 1px rgba(255, 255, 255, 0.95),
    inset 0 12px 14px -12px rgba(255, 255, 255, 0.95),
    inset 0 -10px 14px -10px rgba(255, 255, 255, 0.6),
    inset 0 -1px 2px rgba(0, 0, 0, 0.12);
  text-shadow: 0 1px 1px rgba(255, 255, 255, 0.7);

  &:hover {
    animation: ${shimmer} 2.4s ease-in-out infinite;
  }

  /* Buttons (not the inputs and lists that share this look) lift under the pointer and press
     down when clicked. translate adds to any transform a button is placed with. */
  &:is(button) {
    transition: translate 120ms ease, filter 120ms ease, color 120ms ease;
  }

  /* On hover the glass clears and bends the scene more, a glare sweeps across it, and a bright
     spot follows the pointer (glass.js keeps --glass-x and --glass-y on the hovered button) */
  &:is(button):not(:disabled):hover {
    translate: 0 -2px;
    color: #232836;
    background-image:
      linear-gradient(
        105deg,
        rgba(255, 255, 255, 0) 32%,
        rgba(255, 255, 255, 0.85) 46%,
        #fff 50%,
        rgba(255, 255, 255, 0.85) 54%,
        rgba(255, 255, 255, 0) 68%
      ),
      radial-gradient(
        circle 70px at var(--glass-x, 50%) var(--glass-y, 0%),
        rgba(255, 255, 255, 0.95),
        rgba(255, 255, 255, 0.6) 55%,
        rgba(240, 244, 250, 0.42)
      );
    animation-duration: 1.4s;
    ${glassHoverBackdrop(1, 230)}
  }

  &:is(button):not(:disabled):active {
    translate: 0 1px;
    filter: brightness(0.93);
  }

  @media (prefers-reduced-motion: reduce) {
    &:is(button):not(:disabled):hover,
    &:is(button):not(:disabled):active {
      translate: none;
    }

    &:hover {
      animation: none;
    }
  }

  &:focus-visible {
    outline: 2px solid white;
    outline-offset: 7px;
  }
`;

const Frame = styled.img`
  position: absolute;
  pointer-events: none;
  z-index: 1;
  filter: drop-shadow(0 2px 3px rgba(0, 0, 0, 0.4));
`;

const Sheen = styled.span`
  position: absolute;
  pointer-events: none;
  z-index: 1;
  -webkit-mask-size: 100% 100%;
  mask-size: 100% 100%;
  background: linear-gradient(
      105deg,
      rgba(255, 255, 255, 0) 42%,
      #fff 50%,
      rgba(255, 255, 255, 0) 58%
    )
    no-repeat;
  background-size: 320% 100%;
  background-position: 110% 0;
  transition: background-position 2s ease-in-out;

  button:hover &,
  button:focus-visible & {
    background-position: -10% 0;
  }

  @media (prefers-reduced-motion: reduce) {
    transition: none;
  }
`;

// Measures the element it sits in and wraps it in a matching chrome frame
const ChromeFrame = ({ spikes = true, radius, spikeScale }) => {
  const sheenRef = useRef(null);
  const [frame, setFrame] = useState(null);

  useLayoutEffect(() => {
    const button = sheenRef.current.parentElement;
    const update = () => {
      const { offsetWidth: width, offsetHeight: height } = button;
      if (width && height) setFrame(bakeChromeFrame(width, height, spikes, radius, spikeScale));
    };
    update();
    const observer = new ResizeObserver(update);
    // The border box, which is what's measured: padding changes don't resize the content box
    observer.observe(button, { box: "border-box" });
    return () => observer.disconnect();
  }, [spikes, radius, spikeScale]);

  const place = frame && {
    left: -frame.padding,
    top: -frame.padding,
    width: frame.width,
    height: frame.height,
  };

  return (
    <>
      {frame && <Frame src={frame.url} alt="" style={place} />}
      <Sheen
        ref={sheenRef}
        aria-hidden="true"
        style={
          frame
            ? {
                ...place,
                WebkitMaskImage: `url(${frame.url})`,
                maskImage: `url(${frame.url})`,
              }
            : undefined
        }
      />
    </>
  );
};

export default ChromeFrame;
