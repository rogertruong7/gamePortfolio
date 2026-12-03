import { css } from "styled-components";

// The see-through "liquid glass" look of the buttons and prompts. The #liquid-glass filters in
// index.html bend what's behind them, but only Chromium can use an SVG filter as a backdrop
// filter: anywhere else it would wipe the whole backdrop out, so other browsers get the blur alone.
const REFRACT_CLASS = "glass-refract";

// How far into the glass, as a share of its width or height, its edge bends what's behind it
const EDGE = 0.22;

// How strongly a point this far across (0 to 1) is pushed: hard at the edges, easing to nothing
// in the middle, outwards on both sides
function edgePush(along) {
  if (along < EDGE) return -((1 - along / EDGE) ** 2);
  if (along > 1 - EDGE) return ((along - (1 - EDGE)) / EDGE) ** 2;
  return 0;
}

// The displacement map for the filters: red says how far to move sideways and green how far up
// or down, with mid grey for not at all. It's stretched over each button, so the bend hugs its
// edges whatever its size.
function drawGlassMap() {
  const width = 128;
  const height = 64;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  const image = context.createImageData(width, height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * 4;
      image.data[i] = 128 + 127 * edgePush((x + 0.5) / width);
      image.data[i + 1] = 128 + 127 * edgePush((y + 0.5) / height);
      image.data[i + 2] = 128;
      image.data[i + 3] = 255;
    }
  }
  context.putImageData(image, 0, 0);
  return canvas.toDataURL();
}

export function setupGlass() {
  const chromium = navigator.userAgentData?.brands?.some(({ brand }) => brand === "Chromium");
  if (chromium) {
    const map = drawGlassMap();
    document.querySelectorAll(".glass-map").forEach((image) => image.setAttribute("href", map));
    document.documentElement.classList.add(REFRACT_CLASS);
  }

  // Where the pointer is on the button under it, for the bright spot that follows it on hover
  window.addEventListener(
    "pointermove",
    (event) => {
      const button = event.target instanceof Element ? event.target.closest("button") : null;
      if (!button) return;
      const box = button.getBoundingClientRect();
      button.style.setProperty("--glass-x", `${event.clientX - box.left}px`);
      button.style.setProperty("--glass-y", `${event.clientY - box.top}px`);
    },
    { passive: true }
  );
}

export const glassBackdrop = (blur, saturate) => css`
  -webkit-backdrop-filter: blur(${blur}px) saturate(${saturate}%);
  backdrop-filter: blur(${blur}px) saturate(${saturate}%);

  .${REFRACT_CLASS} & {
    backdrop-filter: url(#liquid-glass) blur(${blur}px) saturate(${saturate}%);
  }
`;

// Clearer glass that bends the scene further, for a button under the pointer
export const glassHoverBackdrop = (blur, saturate) => css`
  -webkit-backdrop-filter: blur(${blur}px) saturate(${saturate}%);
  backdrop-filter: blur(${blur}px) saturate(${saturate}%);

  .${REFRACT_CLASS} & {
    backdrop-filter: url(#liquid-glass-strong) blur(${blur}px) saturate(${saturate}%);
  }
`;

const smokyGlass = css`
  background: rgba(10, 14, 24, 0.28);
  ${glassBackdrop(8, 160)}
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.4),
    inset 0 0 0 1px rgba(255, 255, 255, 0.18),
    0 8px 24px rgba(0, 0, 0, 0.25);
`;

// Smoky glass behind white text, for prompts and the chat
export const glassPanel = css`
  ${smokyGlass}
  text-shadow: 0 1px 3px rgba(0, 0, 0, 0.6);
`;

// The same, for a panel with glass buttons in it. Anything with a backdrop filter hides the page
// behind it from the backdrop filters of what's inside, which would leave the buttons bending
// nothing but the panel's tint. So the panel's glass is a layer behind its content instead. The
// panel has to be positioned.
export const glassPanelHost = css`
  isolation: isolate;
  text-shadow: 0 1px 3px rgba(0, 0, 0, 0.6);

  &::before {
    content: "";
    position: absolute;
    inset: 0;
    z-index: -1;
    border-radius: inherit;
    ${smokyGlass}
  }
`;
