import test from "node:test";
import assert from "node:assert/strict";
import { boardFromFen, fenFromPosition, moveToSan } from "../js/position.js";

const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

test("starting position round-trips through the board editor", () => {
  const position = boardFromFen(START_FEN);
  assert.equal(fenFromPosition(position), START_FEN);
  assert.equal(position.board.flat().filter(Boolean).length, 32);
});

test("FEN import rejects positions without both kings", () => {
  assert.throws(() => boardFromFen("8/8/8/8/8/8/4k3/8 w - - 0 1"));
});

test("Stockfish UCI moves are converted to SAN and checked for legality", () => {
  assert.equal(moveToSan(START_FEN, "e2e4").san, "e4");
  assert.throws(() => moveToSan(START_FEN, "e2e5"), /нелегальный ход/);
});
