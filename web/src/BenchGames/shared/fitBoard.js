// The widest a board can be and still fit the height a game has, for a short screen such as a
// phone on its side. Modal.jsx sets --game-height there. Elsewhere it isn't set, and this never
// wins against a board's usual width.
// used: the height taken by everything else in the game, such as its score and status lines
// across: the board's width for each unit of its height, 1 for a square board
export const fitBoard = (used, across = 1) =>
  `calc((var(--game-height, 10000px) - ${used}px) * ${across})`;
