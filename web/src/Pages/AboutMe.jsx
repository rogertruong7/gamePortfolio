import { useEffect, useState, useRef } from "react";
import styled from "styled-components";
import cat1 from "../assets/roomArt/aboutMeCat1.png";
import cat2 from "../assets/roomArt/aboutMeCat2.png";
import arrowdown from "../assets/arrowdown.gif";
import Typewriter from "typewriter-effect";
import data from "./ShowcaseStatic.json";
import { isActionKey } from "../Helpers/confirmKeys.js";
const aboutMeScript = data.aboutMe.script;
const LAST_LINE = aboutMeScript.length - 1;

// Where to go next, offered once the talking is done. The character walks out and over there.
// A number is the scene of a building, and "lake" jumps into the pond to find Roger.
const NEXT_STOPS = [
  { label: "Go to Projects", stop: 2 },
  { label: "Go to Experiences", stop: 3 },
  { label: "Go to Skills", stop: 4 },
  { label: "See Roger", stop: "lake" },
];
const COLUMNS = 2;
// Narrower than this, the choices stack in one column
const ONE_COLUMN_QUERY = "(max-width: 600px)";

// How many columns the choices are in right now, so the arrow keys move the way they look
function useColumns() {
  const [columns, setColumns] = useState(() =>
    window.matchMedia(ONE_COLUMN_QUERY).matches ? 1 : COLUMNS
  );
  useEffect(() => {
    const query = window.matchMedia(ONE_COLUMN_QUERY);
    const onChange = () => setColumns(query.matches ? 1 : COLUMNS);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);
  return columns;
}

// The choices sit in the dialogue box like a battle menu: arrows or WASD move the pointer, and
// Enter, Space, Z or E picks. The mouse moves it too.
const NextStops = ({ fontSize, onPick }) => {
  const [selected, setSelected] = useState(0);
  const selectedRef = useRef(0);
  selectedRef.current = selected;
  const columns = useColumns();

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.repeat) return;
      const key = event.key.toLowerCase();
      // In one column, left and right do nothing, as there's nothing beside a choice
      const sideways = columns > 1 ? 1 : 0;
      const moves = {
        arrowleft: -sideways,
        a: -sideways,
        arrowright: sideways,
        d: sideways,
        arrowup: -columns,
        w: -columns,
        arrowdown: columns,
        s: columns,
      };
      if (key in moves) {
        event.preventDefault();
        setSelected((current) => {
          const next = current + moves[key];
          return next >= 0 && next < NEXT_STOPS.length ? next : current;
        });
        return;
      }
      if (event.code === "Space" || event.key === "Enter" || isActionKey(event)) {
        event.preventDefault();
        onPick(NEXT_STOPS[selectedRef.current].stop);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onPick, columns]);

  return (
    <>
      <H1 fontSize={fontSize}>Where to next?</H1>
      <Choices role="menu" aria-label="Where to next?">
        {NEXT_STOPS.map(({ label, stop }, index) => (
          <Choice
            key={label}
            type="button"
            role="menuitem"
            $fontSize={fontSize}
            $selected={index === selected}
            onMouseEnter={() => setSelected(index)}
            onFocus={() => setSelected(index)}
            onClick={(event) => {
              event.stopPropagation();
              onPick(stop);
            }}
          >
            <Pointer aria-hidden="true" $shown={index === selected}>
              ▶
            </Pointer>
            {label}
          </Choice>
        ))}
      </Choices>
    </>
  );
};

const AboutMe = ({ setCurrentScene, onGoTo }) => {
  const twRef = useRef(null); // Reference to the Typewriter instance
  const [optionCount, setOptionCount] = useState(-1); // Tracks which script line we’re on
  const [isLoaded, setIsLoaded] = useState(false); // Indicates when second cat image has loaded
  const [canClick, setCanClick] = useState(false); // Whether user can advance text
  const [fontSize, setFontSize] = useState(3); // Dynamic font size in rem
  const [skipText, setSkipText] = useState(-1); // Used to instantly finish typing

  // Advance to the next text block
  const onNextText = () => {
    setSkipText(optionCount);
    setOptionCount((prevCount) => prevCount + 1);
    setCanClick(false);
  };

  // Allow a click/tap to instantly finish the current typewriter animation
  useEffect(() => {
    const finishImmediately = () => {
      const tw = twRef.current;
      if (!tw || optionCount > LAST_LINE) return;
      if (!canClick) {
        tw.stop();
        setCanClick(true);
        setSkipText(optionCount);
      }
    };

    const handleKeySkip = (event) => {
      if (["Space", "Enter", "KeyZ", "KeyE"].includes(event.code)) {
        finishImmediately();
      }
    };

    const selectionContainer = document.getElementById("selectionContainer");
    selectionContainer.addEventListener("click", finishImmediately);
    window.addEventListener("keydown", handleKeySkip);
    return () => {
      selectionContainer.removeEventListener("click", finishImmediately);
      window.removeEventListener("keydown", handleKeySkip);
    };
  }, [fontSize, onNextText]);

  // Handle advancing text on click or keypress once typing is complete
  useEffect(() => {
    const handleClick = () => {
      if (canClick && optionCount <= LAST_LINE) {
        onNextText();
      }
    };

    const selectionContainer = document.getElementById("selectionContainer");
    selectionContainer.addEventListener("click", handleClick);

    const handleKeyDown = (event) => {
      if (
        ["Space", "Enter", "KeyZ", "KeyE"].includes(event.code) &&
        canClick &&
        optionCount <= LAST_LINE
      ) {
        onNextText();
      }
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      selectionContainer.removeEventListener("click", handleClick);
    };
  }, [canClick, optionCount]);

  // Preload the second cat image, initialise first script line after a delay,
  // and adjust fontSize on window resize
  useEffect(() => {
    const img = new Image();
    img.src = cat2;
    img.onload = () => setIsLoaded(true);

    const timeout = setTimeout(() => setOptionCount(0), 500);
    const handleResize = () => {
      if (window.innerWidth > 950) {
        setFontSize(3);
      } else if (window.innerWidth <= 500) {
        setFontSize(1.2);
      } else if (window.innerWidth <= 600) {
        setFontSize(1.5);
      } else if (window.innerWidth <= 950) {
        setFontSize(2);
      }
    };

    handleResize();
    window.addEventListener("resize", handleResize);

    return () => {
      clearTimeout(timeout);
      window.removeEventListener("resize", handleResize);
    };
  }, []);

  // Render a Typewriter for the given script index
  const renderText = (index) => (
    <Typewriter
      key={index}
      options={{ delay: 10 }}
      onInit={(typewriter) => {
        twRef.current = typewriter;
        typewriter
          .typeString(
            `<h1 style='margin: 0; color: white; font-family: Determination Mono, Pixelify Sans, serif; font-size: ${fontSize}rem; padding-right: 0px;'>${aboutMeScript[index]}</h1>`
          )
          .callFunction(() => {
            setCanClick(true);
          })
          .start();
      }}
    />
  );

  // Going on from the last line swaps the talking for where to go next
  const choosing = optionCount > LAST_LINE;
  const shownLine = Math.min(optionCount, LAST_LINE);

  // Simple component for instantly-rendered text
  const Text1 = ({ text, fontSize }) => <H1 fontSize={fontSize}>{text}</H1>;

  return (
    <>
      <Door />
      <Container>
        <GameContainer>
          <ImageWrapper>
            <ImageContainer src={cat1} alt="aboutMeCat1" />
          </ImageWrapper>
          <SelectionContainer id="selectionContainer">
            <TextContainer>
              {choosing ? (
                <NextStops fontSize={fontSize} onPick={onGoTo} />
              ) : (
                optionCount >= 0 &&
                (skipText >= shownLine ? (
                  <Text1 key={shownLine} fontSize={fontSize} text={aboutMeScript[shownLine]} />
                ) : (
                  renderText(shownLine)
                ))
              )}
              {!choosing && canClick && <img style={arrowStyle} src={arrowdown} />}
            </TextContainer>
            {choosing && <ExitButton onClick={() => setCurrentScene(0)}>Exit</ExitButton>}
          </SelectionContainer>
        </GameContainer>
      </Container>
    </>
  );
};

const arrowStyle = {
  width: "30px",
  height: "50px",
  position: "absolute",
  right: "0",
  bottom: "0",
};

const ExitButton = styled.button`
  font-family: "Pixelify Sans", serif;
  background-color: white;
  border: none;
  border-radius: 20px;
  padding: 10px 15px;
  font-size: 14px;
  font-weight: bold;
  color: #666;
  cursor: pointer;
  width: 100px;
  position: absolute;
  bottom: 20px;
  right: 20px;

  &:hover {
    background-color: rgb(171, 171, 171);
  }

  @media (max-width: 1108px) {
    left: 20px;
    right: none;
  }

  /* Under the choices on a phone, so it can't sit on top of them in a short box */
  @media (max-width: 600px) {
    position: static;
    margin-top: 16px;
  }
`;

// Two even columns, so every choice keeps its place whichever one is picked
const Choices = styled.div`
  display: grid;
  grid-template-columns: repeat(${COLUMNS}, minmax(0, 1fr));
  gap: 0.9em 2em;
  max-width: 900px;

  @media ${ONE_COLUMN_QUERY} {
    grid-template-columns: minmax(0, 1fr);
    gap: 0.6em;
  }
`;

const Choice = styled.button`
  display: flex;
  align-items: center;
  gap: 0.3em;
  padding: 0;
  border: none;
  background: none;
  cursor: pointer;
  text-align: left;
  font-family: "Determination Mono", "Pixelify Sans", serif;
  font-size: max(1.1rem, ${({ $fontSize }) => $fontSize * 0.7}rem);
  font-weight: bold;
  line-height: 1.2;
  color: ${({ $selected }) => ($selected ? "#ffe14d" : "white")};

  &:focus-visible {
    outline: 2px dashed white;
    outline-offset: 4px;
  }

  /* On a phone each choice is a full-width row, big enough to tap */
  @media (max-width: 600px) {
    width: 100%;
    min-height: 48px;
    padding: 8px 12px;
    border: 2px solid ${({ $selected }) => ($selected ? "#ffe14d" : "rgba(255, 255, 255, 0.45)")};
    border-radius: 6px;
  }
`;

// Always there and only hidden, so showing it can't change a row's height or width. Its own
// small size keeps a taller fallback font for the arrow from stretching the line.
const Pointer = styled.span`
  flex: none;
  width: 1em;
  font-size: 0.7em;
  line-height: 1;
  color: #ffe14d;
  visibility: ${({ $shown }) => ($shown ? "visible" : "hidden")};
`;

const TextContainer = styled.div`
  display: flex;
  flex-direction: column;
  gap: 20px;
  margin: 0;
  position: relative;
`;

export const Container = styled.div`
  margin: 0;
  height: 100%;
  background-color: black;
  display: flex;
  justify-content: center;
`;

const Door = styled.div`
  margin: 0;
  height: 100vh;
  width: 100vw;
  background-color: black;
  display: flex;
  justify-content: center;
  animation: parabolicMove 1s ease-in-out forwards;
  position: absolute;

  @keyframes parabolicMove {
    0% {
      transform: translateX(0);
    }
    100% {
      transform: translateX(-100%);
    }
  }
`;

const GameContainer = styled.div`
  padding: 0;
  margin: 0;
  display: flex;
  justify-content: center;
  align-items: center;
  flex-direction: column;

  @media (max-width: 1108px) {
    width: 95%;
  }
`;

const SelectionContainer = styled.div`
  width: 1100px;
  height: 50%;
  margin: 0;
  border: 10px solid white;
  background-color: black;
  padding: 50px;
  position: relative;
  cursor: pointer;
  box-sizing: border-box;
  overflow: auto;

  @media (max-width: 1108px) {
    width: 100%;
    height: 50%;
  }

  @media (max-width: 600px) {
    padding: 24px 20px;
  }
`;

const ImageWrapper = styled.div`
  width: 1100px;
  height: 50%;
  overflow: hidden;
  display: flex;
  justify-content: center;
  align-items: center;

  @media (max-width: 1108px) {
    width: 95%;
    height: 50%;
  }
`;

const ImageContainer = styled.img`
  width: 100%;
  height: 100%;
  object-fit: cover;
  image-rendering: pixelated;
`;

const H1 = styled.h1`
  margin: 0;
  color: white;
  font-family: "Determination Mono", "Pixelify Sans", serif;
  font-size: ${({ fontSize }) => fontSize}rem;
  padding-right: 0;
`;

export default AboutMe;
