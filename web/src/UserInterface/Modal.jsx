import { useLayoutEffect, useRef } from "react";
import styled from "styled-components";
import "@fontsource/zen-kaku-gothic-new/500.css";
import "@fontsource/zen-kaku-gothic-new/700.css";
import ChromeFrame, { chromeButton } from "./ChromeFrame.jsx";

// The same palette and type as the project pages (Pages/DocumentPage.jsx).
export const ink = "#14235A";
export const inkSoft = "#46557F";
export const crimson = "#A8123F";
// The blue from the loading bar's gel blocks. The action button takes focus on open, so this
// ring can show as soon as the popup appears, and it reads as "this is the default button".
export const focusBlue = "#1F7FD6";
const sky = "#86CDEB";
export const paper = "#F7FBFD";
export const body = '"Zen Kaku Gothic New", "Hiragino Sans", system-ui, sans-serif';
export const pixel = '"Pixelify Sans", "Zen Kaku Gothic New", sans-serif';

// A native <dialog> keeps focus inside and sits above the HUD buttons.
const Modal = ({
  title,
  tagline,
  actionLabel,
  onClose,
  // Escape and the backdrop go here when they shouldn't do the same as the action button
  onCancel = onClose,
  closeOnBackdrop = false,
  // An optional second choice beside the action button: { label, onClick }
  secondaryAction,
  // true for a wider popup on big screens, or a number of pixels for one that's that wide wherever
  // it fits, phones included
  wide = false,
  // Drops the tagline on phones, for a popup that needs the room more than the words
  taglineOnPhones = true,
  // Fills the whole screen on phones, for a popup with a game in it that needs every bit of room
  fullscreenOnPhones = false,
  // Keeps the two buttons side by side on phones, for short labels, rather than stacked
  pairedOnPhones = false,
  footer,
  children,
}) => {
  const dialogRef = useRef(null);
  const actionRef = useRef(null);

  useLayoutEffect(() => {
    dialogRef.current.showModal();
    actionRef.current.focus();
  }, []);

  return (
    <Shell
      ref={dialogRef}
      $wide={wide}
      $full={fullscreenOnPhones}
      aria-labelledby="modal-title"
      onCancel={(e) => {
        e.preventDefault();
        onCancel();
      }}
      // Otherwise the game hears these keys and walks the player around behind the popup.
      onKeyDown={(e) => e.stopPropagation()}
      onMouseDown={(e) => {
        if (closeOnBackdrop && e.target === e.currentTarget) onCancel();
      }}
    >
      <Card $full={fullscreenOnPhones}>
        <Inner $full={fullscreenOnPhones}>
          <Head>
            <Title id="modal-title">{title}</Title>
            {tagline && <Tagline $onPhones={taglineOnPhones}>{tagline}</Tagline>}
          </Head>
          <Content>{children}</Content>
          <Foot>
            <FootNote>{footer}</FootNote>
            <Actions $paired={pairedOnPhones}>
              {secondaryAction && (
                <ActionButton type="button" onClick={secondaryAction.onClick}>
                  {secondaryAction.label}
                  <ChromeFrame />
                </ActionButton>
              )}
              <ActionButton ref={actionRef} type="button" onClick={onClose}>
                {actionLabel}
                <ChromeFrame />
              </ActionButton>
            </Actions>
          </Foot>
        </Inner>
        <ChromeFrame spikeScale={2} />
      </Card>
    </Shell>
  );
};

const MAX_HEIGHT = "calc(100dvh - 64px)";
export const WIDE_FROM = 1060;
export const PHONE = "(max-width: 520px)";
// A phone on its side, or with its keyboard up: wide enough not to count as a phone, but too short
// for a popup with a game in it to leave the game any room unless it fills the screen
const SHORT = "(max-height: 520px)";

const Shell = styled.dialog`
  position: fixed;
  inset: 0;
  box-sizing: border-box;
  width: min(700px, calc(100vw - 56px));
  max-width: none;
  height: fit-content;
  max-height: ${MAX_HEIGHT};
  margin: auto;
  padding: 0;
  border: 0;
  overflow: visible;
  background: none;
  color: ${ink};
  font-family: ${body};
  cursor: default;

  @media (min-width: ${WIDE_FROM}px) {
    width: ${({ $wide }) => ($wide ? "980px" : "700px")};
  }

  ${({ $wide }) =>
    typeof $wide === "number" &&
    `
      width: min(${$wide}px, calc(100vw - 56px));

      @media (min-width: ${WIDE_FROM}px) {
        width: min(${$wide}px, calc(100vw - 56px));
      }
    `}

  &::backdrop {
    background: rgba(11, 22, 64, 0.62);
  }

  & *,
  & *::before,
  & *::after {
    box-sizing: border-box;
  }

  & :focus-visible {
    outline: 3px solid ${focusBlue};
    outline-offset: 3px;
  }

  @media ${PHONE} {
    /* Narrower margins on phones, leaving just enough for the frame's spikes */
    width: calc(100vw - 28px);

    ${({ $full }) =>
      $full &&
      `
        width: 100vw;
        height: 100dvh;
        max-height: 100dvh;
      `}
  }

  @media ${SHORT} {
    ${({ $full }) =>
      $full &&
      `
        width: 100vw;
        height: 100dvh;
        max-height: 100dvh;
      `}
  }
`;

// The chrome frame measures this element and wraps around it.
const Card = styled.div`
  position: relative;
  isolation: isolate;
  display: flex;
  max-height: ${MAX_HEIGHT};
  border-radius: 20px;

  @media ${PHONE} {
    ${({ $full }) =>
      $full &&
      `
        height: 100%;
        max-height: none;
        border-radius: 0;

        /* The chrome frame would sit off the edges of the screen */
        & > img,
        & > span {
          display: none;
        }
      `}
  }

  @media ${SHORT} {
    ${({ $full }) =>
      $full &&
      `
        height: 100%;
        max-height: none;
        border-radius: 0;

        & > img,
        & > span {
          display: none;
        }
      `}
  }
`;

const Inner = styled.div`
  display: flex;
  flex-direction: column;
  width: 100%;
  min-height: 0;
  overflow: hidden;
  border-radius: 20px;
  background: ${paper};

  @media ${PHONE} {
    border-radius: ${({ $full }) => ($full ? "0" : "20px")};
  }

  /* On a short screen the title and buttons shrink to thin bars, so the game gets the height */
  @media ${SHORT} {
    ${({ $full }) =>
      $full &&
      `
        border-radius: 0;

        & > header {
          padding: 10px 18px;
        }
        & > header h2 {
          font-size: 22px;
        }
        & > header p {
          display: none;
        }
        & > div {
          padding: 12px 18px;
          /* About the height left for the game between the two bars. Boards size themselves
             against it (fitBoard in BenchGames/shared/gameParts.jsx), so they don't run off the
             bottom. */
          --game-height: calc(100dvh - 115px);
        }
        & > footer {
          padding: 8px 18px;
        }
        & > footer button {
          width: auto;
          min-width: 0;
          padding: 6px 18px;
          font-size: 15px;
        }
      `}
  }
`;

const Head = styled.header`
  flex: none;
  padding: 30px 32px 24px;
  background: ${sky};

  @media (max-width: 520px) {
    padding: 20px 18px 16px;
  }
`;

const Title = styled.h2`
  margin: 0;
  font: 600 clamp(34px, 7vw, 46px) / 1.05 ${pixel};
  letter-spacing: -0.01em;

  @media ${PHONE} {
    font-size: 28px;
  }
`;

const Tagline = styled.p`
  margin: 8px 0 0;
  font: 500 18px / 1.45 ${body};

  @media (max-width: 520px) {
    display: ${({ $onPhones }) => ($onPhones ? "block" : "none")};
    margin-top: 6px;
    font-size: 15px;
  }
`;

const Content = styled.div`
  container-type: inline-size;
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  padding: 26px 32px 28px;
  font: 500 17px / 1.55 ${body};
  user-select: text;
  scrollbar-color: ${ink} ${paper};

  @media (max-width: 520px) {
    padding: 18px 18px 20px;
    font-size: 15px;
  }
`;

const Foot = styled.footer`
  flex: none;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: 16px 24px;
  padding: 20px 32px 24px;
  border-top: 2px solid rgba(20, 35, 90, 0.12);

  @media (max-width: 520px) {
    gap: 12px;
    padding: 14px 18px 18px;
  }
`;

const FootNote = styled.div`
  flex: 1 1 220px;
  min-width: 0;
  color: ${inkSoft};
  font: 500 15px / 1.4 ${body};

  @media ${PHONE} {
    font-size: 13px;
  }
`;

// The buttons stay side by side and wrap below the footnote together, never one at a time.
const Actions = styled.div`
  flex: none;
  display: flex;
  gap: 20px;
  margin-left: auto;

  @media ${PHONE} {
    flex-direction: ${({ $paired }) => ($paired ? "row" : "column")};
    width: 100%;
    gap: 12px;

    ${({ $paired }) =>
      $paired &&
      `
        & > button {
          flex: 1 1 0;
        }
      `}
  }
`;

const ActionButton = styled.button`
  ${chromeButton}
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  white-space: nowrap;
  flex: none;
  min-width: 170px;
  padding: 13px 26px;
  color: ${ink};
  font-size: 18px;
  /* Above 500, Pixelify closes up its "C" and "Close" reads as "Olose". */
  font-weight: 500;
  cursor: pointer;

  &:focus-visible {
    outline: 3px solid ${focusBlue};
    outline-offset: 6px;
  }

  @media (max-width: 520px) {
    width: 100%;
    min-width: 0;
    padding: 10px 18px;
    font-size: 16px;
  }
`;

export const SectionTitle = styled.h3`
  margin: 0 0 18px;
  font: 600 26px / 1.15 ${pixel};

  @media ${PHONE} {
    margin-bottom: 12px;
    font-size: 20px;
  }
`;

export default Modal;
