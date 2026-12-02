import { useState, useEffect, useLayoutEffect, useRef } from "react";
import styled, { css, keyframes } from "styled-components";
import { track } from "../Visits/visitLog.js";
import { isActionKey } from "../Helpers/confirmKeys.js";

const PER_PAGE = 4;
const PER_SIDE = 2;
// Below this the book closes to a single page, with up to four entries on it
const SINGLE_PAGE_QUERY = "(max-width: 650px)";
const REDUCED_MOTION = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
// A turning page swings for TURN_MS, and the second page of a spread starts TURN_STAGGER_MS late
const TURN_MS = 260;
const TURN_STAGGER_MS = 90;

// What goes under an entry's title: a project's kind, or the job an experience was
function subtitle(entry) {
  if (entry.kind === "experience") return entry.option.split(" - ").slice(1).join(" - ");
  return entry.category;
}

// A line or two about the entry: the short phrase from a project's menu name, such as "Speak a
// language with AI role-play", or the start of its tagline when it doesn't have one
function blurb(entry) {
  const [, phrase] = entry.option.split(": ");
  if (phrase) return phrase.replace(/\s*\([^)]*\)\s*$/, "");
  return entry.tagline;
}

// As many entries as fit the book's height: up to four on one page, or up to two a side on a
// spread. A short phone gets three, and a short, wide window gets one a side, rather than the last
// spilling over the book's edge. Returns how many go on each page.
function useEntriesThatFit(pagesRef, singlePage, spread) {
  const most = singlePage ? PER_PAGE : PER_SIDE;
  const [fit, setFit] = useState(most);
  // The tallest entry seen at the book's current size, kept across page turns. Measuring only the
  // entries on show would let a page with a tall entry drop the count, which re-pages onto short
  // entries that raise it again, and back, until React gives up on the endless re-render.
  const seen = useRef({ size: "", tallest: 0 });
  useLayoutEffect(() => {
    const pages = pagesRef.current;
    if (!pages) return;
    const measure = () => {
      const page = pages.firstElementChild;
      const entries = [...pages.children].flatMap((side) => [...side.children]);
      if (!page || entries.length === 0) return;
      const style = getComputedStyle(page);
      const gap = parseFloat(style.rowGap) || 0;
      const room =
        pages.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
      const size = `${pages.clientWidth}x${pages.clientHeight}x${most}`;
      if (seen.current.size !== size) seen.current = { size, tallest: 0 };
      const tallest = Math.max(seen.current.tallest, ...entries.map((entry) => entry.offsetHeight));
      seen.current.tallest = tallest;
      const next = Math.max(1, Math.min(most, Math.floor((room + gap) / (tallest + gap))));
      setFit((current) => (current === next ? current : next));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(pages);
    return () => observer.disconnect();
  }, [pagesRef, most, spread]);
  return Math.min(fit, most);
}

function useSinglePage() {
  const [singlePage, setSinglePage] = useState(() => window.matchMedia(SINGLE_PAGE_QUERY).matches);
  useEffect(() => {
    const mediaQuery = window.matchMedia(SINGLE_PAGE_QUERY);
    const onChange = (e) => setSinglePage(e.matches);
    mediaQuery.addEventListener("change", onChange);
    return () => mediaQuery.removeEventListener("change", onChange);
  }, []);
  return singlePage;
}

// The menu reads like the contents of an open book: two entries on the left page, two on the
// right (one a side when the window is too short), and the arrows turn to the next spread.
// `active` is false while an open page covers the menu, so its keys stay with that page. When the
// page sits beside the book instead, the book keeps its keys.
const OptionSelector = ({ setPageToShow, entries, section, active }) => {
  const [spread, setSpread] = useState(0);
  const [selectedIndex, setSelectedIndex] = useState(0);
  // Which way the last page turn went, so the new page swings in from the right side
  const [turn, setTurn] = useState(null);
  // True while a page is mid-swing. Its near edge pokes past the book then, so the book clips it
  // rather than let the menu's box flash a scrollbar.
  const [turning, setTurning] = useState(false);
  const singlePage = useSinglePage();
  const pagesRef = useRef(null);
  const perSide = useEntriesThatFit(pagesRef, singlePage, spread);
  const perPage = singlePage ? perSide : perSide * 2;

  // When the number per page changes, stay on the entry that was picked
  const [shownPerPage, setShownPerPage] = useState(perPage);
  if (shownPerPage !== perPage) {
    const picked = spread * shownPerPage + selectedIndex;
    setShownPerPage(perPage);
    setSpread(Math.floor(picked / perPage));
    setSelectedIndex(picked % perPage);
  }

  const spreadCount = Math.ceil(entries.length / perPage);
  const onSpread = entries.slice(spread * perPage, (spread + 1) * perPage);
  const lastIndex = onSpread.length - 1;

  const turnTo = (next, index) => {
    if (next < 0 || next >= spreadCount) return;
    const count = Math.min(perPage, entries.length - next * perPage);
    setTurn(next > spread ? "forward" : "back");
    if (!REDUCED_MOTION) setTurning(true);
    setSpread(next);
    setSelectedIndex(Math.min(index, count - 1));
  };

  useEffect(() => {
    if (!turning) return;
    const timer = setTimeout(() => setTurning(false), TURN_MS + TURN_STAGGER_MS);
    return () => clearTimeout(timer);
  }, [turning, spread]);

  const open = (index) => {
    const entry = onSpread[index];
    if (!entry) return;
    track("open_item", `${section}: ${entry.option}`);
    setPageToShow(spread * perPage + index + 1);
  };

  // On one page the entries run straight down. On two, up and down stay on a page, and left and
  // right cross the spine, turning the page at either edge.
  const move = (direction) => {
    const column = Math.floor(selectedIndex / perSide);
    const row = selectedIndex % perSide;
    if (singlePage) {
      if (direction === "left") turnTo(spread - 1, 0);
      if (direction === "right") turnTo(spread + 1, 0);
      if (direction === "up") {
        if (selectedIndex > 0) setSelectedIndex(selectedIndex - 1);
        else turnTo(spread - 1, perPage - 1);
      }
      if (direction === "down") {
        if (selectedIndex < lastIndex) setSelectedIndex(selectedIndex + 1);
        else turnTo(spread + 1, 0);
      }
      return;
    }
    if (direction === "up" && row > 0) setSelectedIndex(selectedIndex - 1);
    if (direction === "down" && row < perSide - 1 && selectedIndex < lastIndex) {
      setSelectedIndex(selectedIndex + 1);
    }
    if (direction === "left") {
      if (column === 1) setSelectedIndex(row);
      else turnTo(spread - 1, perSide + row);
    }
    if (direction === "right") {
      if (column === 0 && lastIndex >= perSide) setSelectedIndex(Math.min(perSide + row, lastIndex));
      else if (column === 1 || lastIndex < perSide) turnTo(spread + 1, row);
    }
  };

  useEffect(() => {
    if (!active) return;
    const KEYS = {
      arrowleft: "left",
      a: "left",
      arrowright: "right",
      d: "right",
      arrowup: "up",
      w: "up",
      arrowdown: "down",
      s: "down",
    };
    const onKeyDown = (e) => {
      // A focused control handles its own keys: Enter presses a button or follows a link, and the
      // arrows seek and change the volume of a video
      const target = e.target instanceof Element ? e.target : null;
      if (target?.closest("input, textarea, select, video, [contenteditable='true']")) return;
      if (e.key === "Enter" || isActionKey(e)) {
        if (target?.closest("button, a[href]")) return;
        open(selectedIndex);
        return;
      }
      const direction = KEYS[e.key.toLowerCase()];
      if (!direction) return;
      e.preventDefault();
      move(direction);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  const sides = singlePage ? [onSpread] : [onSpread.slice(0, perSide), onSpread.slice(perSide)];
  const firstPageNumber = spread * (singlePage ? 1 : 2) + 1;

  return (
    <Book>
      <Pages ref={pagesRef} $singlePage={singlePage} $turning={turning}>
        {sides.map((side, sideIndex) => (
          <Page
            key={`${spread}-${sideIndex}`}
            $side={sideIndex === 0 ? "left" : "right"}
            $turn={REDUCED_MOTION ? null : turn}
          >
            {side.map((entry, i) => {
              const index = sideIndex * perSide + i;
              const selected = selectedIndex === index;
              return (
                <Entry
                  key={entry.slug}
                  type="button"
                  onMouseEnter={() => setSelectedIndex(index)}
                  onFocus={() => setSelectedIndex(index)}
                  onClick={() => open(index)}
                  aria-current={selected}
                >
                  <SoulSlot aria-hidden="true">{selected && <Soul />}</SoulSlot>
                  <EntryText>
                    <TitleLine>
                      <Title title={entry.title}>{entry.title}</Title>
                      <Leader aria-hidden="true" />
                      <Period>{entry.period}</Period>
                    </TitleLine>
                    <Subtitle>{subtitle(entry)}</Subtitle>
                    {!singlePage && <Blurb>{blurb(entry)}</Blurb>}
                  </EntryText>
                </Entry>
              );
            })}
          </Page>
        ))}
      </Pages>
      <Footer $singlePage={singlePage}>
        <FooterSide>
          <TurnButton
            type="button"
            onClick={() => turnTo(spread - 1, 0)}
            disabled={spread === 0}
            aria-label="Previous page"
          >
            &#9664;
          </TurnButton>
          <PageNumber>
            {singlePage ? `page ${spread + 1} / ${spreadCount}` : `- ${firstPageNumber} -`}
          </PageNumber>
          {singlePage && (
            <TurnButton
              type="button"
              onClick={() => turnTo(spread + 1, 0)}
              disabled={spread === spreadCount - 1}
              aria-label="Next page"
            >
              &#9654;
            </TurnButton>
          )}
        </FooterSide>
        {!singlePage && (
          <FooterSide $right>
            <span aria-hidden="true" />
            <PageNumber>{`- ${firstPageNumber + 1} -`}</PageNumber>
            <TurnButton
              type="button"
              onClick={() => turnTo(spread + 1, 0)}
              disabled={spread === spreadCount - 1}
              aria-label="Next page"
            >
              &#9654;
            </TurnButton>
          </FooterSide>
        )}
      </Footer>
    </Book>
  );
};

// Undertale's red SOUL, the cursor beside whichever entry is picked
const Soul = () => (
  <svg viewBox="0 0 7 6" shapeRendering="crispEdges" width="100%" height="100%">
    <path
      fill="#ff0000"
      d="M1 0h2v1h1V0h2v1h1v2H6v1H5v1H4v1H3V5H2V4H1V3H0V1h1z"
    />
  </svg>
);

const turnFromSpine = keyframes`
  from { transform: perspective(1200px) rotateY(var(--turn-from)); opacity: 0; }
  to { transform: perspective(1200px) rotateY(0deg); opacity: 1; }
`;

const Book = styled.div`
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  border: 2px solid white;
  border-radius: 4px;
  /* The edges of the pages underneath */
  box-shadow:
    0 4px 0 -1px black,
    0 5px 0 0 #8a8a8a,
    0 9px 0 -1px black,
    0 10px 0 0 #4a4a4a;
  margin-bottom: 10px;
`;

const Pages = styled.div`
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: ${({ $singlePage }) => ($singlePage ? "1fr" : "1fr 1fr")};
  /* One page always clips, so nothing can spill over the book's edge while it measures */
  overflow: ${({ $turning, $singlePage }) => ($turning || $singlePage ? "hidden" : "visible")};
`;

const Page = styled.div`
  display: flex;
  flex-direction: column;
  /* The space left over goes evenly above, between and below the entries. Only this small gap
     and padding are fixed, which is all the fitting counts on. */
  justify-content: space-evenly;
  gap: 8px;
  min-width: 0;
  padding: 8px clamp(8px, 2vw, 32px);
  transform-origin: ${({ $side }) => ($side === "left" ? "right" : "left")} center;

  /* The spine: a double line down the middle */
  ${({ $side }) =>
    $side === "right" &&
    css`
      border-left: 6px double white;
    `}

  /* Pages turning forward swing in from the right, and back from the left */
  ${({ $turn, $side }) =>
    $turn &&
    css`
      --turn-from: ${$side === "left" ? "70deg" : "-70deg"};
      animation: ${turnFromSpine} ${TURN_MS}ms ease-out both;
      animation-delay: ${($turn === "forward") === ($side === "left") ? 0 : TURN_STAGGER_MS}ms;
    `}
`;

const Entry = styled.button`
  display: flex;
  align-items: flex-start;
  gap: clamp(6px, 1vw, 14px);
  width: 100%;
  padding: 0;
  border: 0;
  background: none;
  color: white;
  text-align: left;
  font-family: "Determination Mono", "Pixelify Sans", serif;
  cursor: pointer;

  &:focus-visible {
    outline: 2px dashed white;
    outline-offset: 4px;
  }
`;

const SoulSlot = styled.span`
  flex-shrink: 0;
  width: clamp(14px, 1.6vw, 22px);
  height: clamp(12px, 1.4vw, 19px);
  /* Sits level with the middle of the title's first line */
  margin-top: calc((1.25em - clamp(12px, 1.4vw, 19px)) / 2);
  font-size: clamp(1.05rem, 0.8rem + 0.85vw, 1.7rem);
`;

const EntryText = styled.span`
  display: flex;
  flex-direction: column;
  gap: 4px;
  flex: 1;
  min-width: 0;
`;

const TitleLine = styled.span`
  display: flex;
  align-items: baseline;
  gap: 8px;
  font-size: clamp(1.05rem, 0.8rem + 0.85vw, 1.7rem);
  line-height: 1.25;
`;

// Every line of an entry is cut to a fixed length, so all entries stand the same height and the
// number that fit a page doesn't change from one page to the next
const Title = styled.span`
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

// The row of dots that leads from a title to its date, as in a book's contents
const Leader = styled.span`
  flex: 1;
  min-width: 12px;
  border-bottom: 3px dotted #8a8a8a;
  transform: translateY(-0.2em);
`;

const Period = styled.span`
  flex-shrink: 0;
  font-size: 0.7em;
  color: #cfcfcf;
  white-space: nowrap;
`;

const Subtitle = styled.span`
  font-size: clamp(0.72rem, 0.62rem + 0.35vw, 1rem);
  color: #9a9a9a;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

// One line, so two entries a side fit the book on a 1080p screen
const Blurb = styled.span`
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: #cfcfcf;
  font-size: clamp(0.8rem, 0.65rem + 0.4vw, 1.05rem);
  line-height: 1.35;
`;

const Footer = styled.div`
  display: grid;
  grid-template-columns: ${({ $singlePage }) => ($singlePage ? "1fr" : "1fr 1fr")};
  border-top: 2px solid white;
`;

// A page's number in the middle, with the arrow that turns it on its outside edge
const FooterSide = styled.div`
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
  padding: 2px 8px 4px;

  & > :first-child {
    justify-self: start;
  }

  & > :last-child {
    justify-self: end;
  }

  ${({ $right }) =>
    $right &&
    css`
      border-left: 6px double white;
    `}
`;

const PageNumber = styled.span`
  font-family: "Determination Mono", "Pixelify Sans", serif;
  font-size: clamp(0.8rem, 0.7rem + 0.3vw, 1rem);
  color: #9a9a9a;
  white-space: nowrap;
`;

const TurnButton = styled.button`
  padding: 2px 10px;
  border: 2px solid transparent;
  border-radius: 6px;
  background: none;
  color: #9a9a9a;
  font-size: clamp(1rem, 0.8rem + 0.6vw, 1.5rem);
  cursor: pointer;

  &:hover:not(:disabled),
  &:focus-visible {
    border-color: white;
    color: white;
    outline: none;
  }

  &:disabled {
    visibility: hidden;
  }
`;

export default OptionSelector;
