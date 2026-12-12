import { Chess } from "../vendor/chess.js";

export const PIECE_CODES = ["K", "Q", "R", "B", "N", "P", "k", "q", "r", "b", "n", "p"];
export const PIECE_GLYPHS = {
  K: "♔", Q: "♕", R: "♖", B: "♗", N: "♘", P: "♙",
  k: "♚", q: "♛", r: "♜", b: "♝", n: "♞", p: "♟",
};

export function boardFromFen(fen) {
  const chess = new Chess(fen);
  const board = chess.board().map((rank) => rank.map((piece) => {
    if (!piece) return null;
    return piece.color === "w" ? piece.type.toUpperCase() : piece.type;
  }));
  return { board, turn: chess.turn(), castling: castlingFromFen(fen), enPassant: chess.fen().split(" ")[3] };
}

function castlingFromFen(fen) {
  return fen.split(/\s+/)[2] || "-";
}

export function fenFromPosition({ board, turn = "w", castling = "-", enPassant = "-" }) {
  if (!Array.isArray(board) || board.length !== 8 || board.some((rank) => !Array.isArray(rank) || rank.length !== 8)) {
    throw new Error("На доске должно быть ровно 64 клетки");
  }
  const placement = board.map((rank) => {
    let empty = 0;
    let encoded = "";
    for (const piece of rank) {
      if (piece == null) {
        empty += 1;
      } else {
        if (!PIECE_CODES.includes(piece)) throw new Error(`Неизвестная фигура: ${piece}`);
        if (empty) encoded += empty;
        encoded += piece;
        empty = 0;
      }
    }
    if (empty) encoded += empty;
    return encoded;
  }).join("/");
  const fen = `${placement} ${turn} ${castling || "-"} ${enPassant || "-"} 0 1`;
  new Chess(fen);
  return fen;
}

export function moveToSan(fen, uci) {
  if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/i.test(uci)) {
    throw new Error("Движок вернул некорректный ход");
  }
  const chess = new Chess(fen);
  try {
    const move = chess.move({
      from: uci.slice(0, 2),
      to: uci.slice(2, 4),
      ...(uci[4] ? { promotion: uci[4].toLowerCase() } : {}),
    });
    if (!move) throw new Error("Движок вернул нелегальный ход для этой позиции");
    return move;
  } catch (error) {
    throw new Error("Движок вернул нелегальный ход для этой позиции", { cause: error });
  }
}
