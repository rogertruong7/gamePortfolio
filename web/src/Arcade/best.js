import { readStore, writeStore } from "../Helpers/storage.js";

// Each arcade game's best score, or for a race its best time, on this browser

const keyOf = (game) => `arcadeBest-${game}`;

export function readBest(game) {
  const value = Number(readStore(keyOf(game)));
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

// Keeps the score if it beats the best, and says whether it did
export function saveBest(game, score) {
  if (!Number.isFinite(score) || score <= readBest(game)) return false;
  writeStore(keyOf(game), String(Math.floor(score)));
  return true;
}

const timeKeyOf = (game) => `arcadeBestTime-${game}`;

// The quickest time in milliseconds, or 0 when there isn't one yet
export function readBestTime(game) {
  const value = Number(readStore(timeKeyOf(game)));
  return Number.isFinite(value) && value > 0 ? Math.round(value) : 0;
}

// Keeps the time if it's quicker than the best, and says whether it was
export function saveBestTime(game, ms) {
  if (!Number.isFinite(ms) || ms <= 0) return false;
  const best = readBestTime(game);
  if (best && Math.round(ms) >= best) return false;
  writeStore(timeKeyOf(game), String(Math.round(ms)));
  return true;
}
