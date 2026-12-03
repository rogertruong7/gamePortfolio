import { useEffect } from "react";
import styled from "styled-components";
import ChromeFrame, { chromeButton } from "./ChromeFrame.jsx";
import { NARROW_HUD } from "./hudCorner.js";
import { isModalOpen } from "../Helpers/modal.js";

// Switches between looking at the character and looking out through its eyes. Sits on top of
// the stack in the bottom right, over the wardrobe. Phones have no way to drag the view around,
// so it's left off there.
const Button = styled.button`
  ${chromeButton}
  position: absolute;
  bottom: 268px;
  right: 20px;
  z-index: 103;
  width: 80px;
  margin: 0 5px;
  padding: 6px 8px;
  font-size: 13px;
  font-weight: bold;
  line-height: 1.15;
  cursor: pointer;

  @media ${NARROW_HUD} {
    display: none;
  }
`;

const typing = (target) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));

const ViewButton = ({ firstPerson, onToggle }) => {
  // V switches too
  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key.toLowerCase() !== "v" || event.repeat || isModalOpen()) return;
      if (event.metaKey || event.ctrlKey || event.altKey || typing(event.target)) return;
      onToggle();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onToggle]);

  return (
    <Button
      type="button"
      aria-pressed={firstPerson}
      title={firstPerson ? "Back to watching your character (V)" : "See through your character's eyes (V)"}
      onClick={onToggle}
    >
      {firstPerson ? "3rd person" : "1st person"}
      <ChromeFrame />
    </Button>
  );
};

export default ViewButton;
