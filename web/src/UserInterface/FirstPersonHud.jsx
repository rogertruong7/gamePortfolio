import styled from "styled-components";
import { glassPanel } from "./glass.js";

// What's drawn over the town while looking through the character's eyes: a dot in the middle and
// how to leave

const Layer = styled.div`
  position: absolute;
  inset: 0;
  z-index: 50;
  pointer-events: none;
`;

const Dot = styled.div`
  position: absolute;
  top: 50%;
  left: 50%;
  width: 6px;
  height: 6px;
  margin: -3px 0 0 -3px;
  border-radius: 50%;
  background: white;
  box-shadow: 0 0 0 1.5px rgba(0, 0, 0, 0.55);
`;

// Under the menu along the top
const Note = styled.p`
  position: absolute;
  top: 72px;
  left: 50%;
  translate: -50% 0;
  margin: 0;
  padding: 6px 14px;
  border-radius: 10px;
  ${glassPanel}
  color: white;
  font: 14px "Pixelify Sans", serif;
  white-space: nowrap;
`;

const FirstPersonHud = () => (
  <Layer>
    <Dot />
    <Note>Esc to exit first person</Note>
  </Layer>
);

export default FirstPersonHud;
