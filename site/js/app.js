import { Chess } from "../vendor/chess.js";
import { boardFromFen, fenFromPosition, PIECE_CODES, PIECE_GLYPHS, moveToSan } from "./position.js";
import { BrowserEngine } from "./stockfish.js";

const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const elements = {
  board: document.querySelector("#board"),
  picker: document.querySelector("#piece-picker"),
  fen: document.querySelector("#fen-input"),
  turn: document.querySelector("#turn-input"),
  castling: document.querySelector("#castling-input"),
  enPassant: document.querySelector("#ep-input"),
  loadFen: document.querySelector("#load-fen"),
  reset: document.querySelector("#reset-button"),
  analyze: document.querySelector("#analyze-button"),
  result: document.querySelector("#result"),
  resultText: document.querySelector("#result-text"),
  camera: document.querySelector("#camera"),
  cameraPlaceholder: document.querySelector("#camera-placeholder"),
  cameraButton: document.querySelector("#camera-button"),
  cameraStatus: document.querySelector("#camera-status"),
};

let position = boardFromFen(START_FEN);
let selectedPiece = "P";
let cameraStream = null;
let engine = null;
let highlightedSquares = [];

function renderPicker() {
  elements.picker.replaceChildren();
  for (const code of PIECE_CODES) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `piece-choice${selectedPiece === code ? " active" : ""}`;
    button.textContent = PIECE_GLYPHS[code];
    button.setAttribute("aria-label", code === code.toUpperCase() ? `Белая ${pieceName(code)}` : `Чёрная ${pieceName(code)}`);
    button.addEventListener("click", () => {
      selectedPiece = code;
      renderPicker();
    });
    elements.picker.append(button);
  }
  const clear = document.createElement("button");
  clear.type = "button";
  clear.className = `piece-choice clear-choice${selectedPiece === null ? " active" : ""}`;
  clear.textContent = "Убрать";
  clear.addEventListener("click", () => {
    selectedPiece = null;
    renderPicker();
  });
  elements.picker.append(clear);
}

function pieceName(code) {
  return ({ K: "король", Q: "ферзь", R: "ладья", B: "слон", N: "конь", P: "пешка" })[code.toUpperCase()];
}

function squareName(row, col) {
  return `${String.fromCharCode(97 + col)}${8 - row}`;
}

function renderBoard() {
  elements.board.replaceChildren();
  for (let row = 0; row < 8; row += 1) {
    for (let col = 0; col < 8; col += 1) {
      const code = position.board[row][col];
      const square = document.createElement("button");
      square.type = "button";
      square.className = `square ${(row + col) % 2 ? "dark" : "light"}`;
      square.setAttribute("role", "gridcell");
      square.setAttribute("aria-label", `${squareName(row, col)}${code ? `, ${pieceName(code)}` : ", пусто"}`);
      if (code) {
        square.classList.add(code === code.toUpperCase() ? "white-piece" : "black-piece");
        const piece = document.createElement("span");
        piece.className = "piece";
        piece.textContent = PIECE_GLYPHS[code];
        square.append(piece);
      }
      const name = squareName(row, col);
      if (highlightedSquares[0] === name) square.classList.add("selected-from");
      if (highlightedSquares[1] === name) square.classList.add("selected-to");
      square.addEventListener("click", () => {
        position.board[row][col] = selectedPiece;
        highlightedSquares = [];
        renderBoard();
        syncFen();
      });
      elements.board.append(square);
    }
  }
}

function syncFen() {
  try {
    position.turn = elements.turn.value;
    position.castling = elements.castling.value.trim() || "-";
    position.enPassant = elements.enPassant.value.trim() || "-";
    elements.fen.value = fenFromPosition(position);
    showResult("Расстановка обновлена. Проверь сторону хода и запусти анализ.");
  } catch (error) {
    elements.fen.value = placementOnly(position.board);
    showResult(error.message, true);
  }
}

function placementOnly(board) {
  return board.map((rank) => {
    let empty = 0;
    let result = "";
    for (const code of rank) {
      if (!code) empty += 1;
      else {
        if (empty) result += empty;
        result += code;
        empty = 0;
      }
    }
    if (empty) result += empty;
    return result;
  }).join("/");
}

function showResult(message, isError = false, move = false) {
  elements.result.classList.toggle("error", isError);
  elements.resultText.textContent = message;
  elements.resultText.classList.toggle("result-move", move);
}

function loadFen() {
  try {
    position = boardFromFen(elements.fen.value.trim());
    elements.turn.value = position.turn;
    elements.castling.value = position.castling;
    elements.enPassant.value = position.enPassant;
    highlightedSquares = [];
    renderBoard();
    showResult("Позиция загружена. Проверь её на доске и запусти анализ.");
  } catch (error) {
    showResult(`Некорректный FEN: ${error.message}`, true);
  }
}

elements.loadFen.addEventListener("click", loadFen);
elements.fen.addEventListener("keydown", (event) => {
  if (event.key === "Enter") loadFen();
});
for (const input of [elements.turn, elements.castling, elements.enPassant]) {
  input.addEventListener("change", syncFen);
}
elements.reset.addEventListener("click", () => {
  position = boardFromFen(START_FEN);
  elements.turn.value = position.turn;
  elements.castling.value = position.castling;
  elements.enPassant.value = position.enPassant;
  highlightedSquares = [];
  renderBoard();
  syncFen();
});

elements.analyze.addEventListener("click", async () => {
  elements.analyze.disabled = true;
  highlightedSquares = [];
  renderBoard();
  try {
    const fen = elements.fen.value.trim();
    const chess = new Chess(fen);
    if (chess.isGameOver()) throw new Error("В этой позиции игра уже завершена");
    showResult("Загружаю Stockfish — первый запуск может занять несколько секунд.");
    engine ??= new BrowserEngine((line) => {
      const depth = line.match(/\bdepth (\d+)/);
      if (depth && elements.analyze.disabled) {
        showResult(`Stockfish анализирует позицию · глубина ${depth[1]}`);
      }
    });
    const uci = await engine.bestMove(fen, 3000);
    const move = moveToSan(fen, uci);
    highlightedSquares = [move.from, move.to];
    renderBoard();
    showResult(`Лучший ход: ${move.san} · ${move.from} → ${move.to}`, false, true);
  } catch (error) {
    showResult(error.message || "Не удалось выполнить анализ", true);
  } finally {
    elements.analyze.disabled = false;
  }
});

elements.cameraButton.addEventListener("click", async () => {
  if (cameraStream) {
    cameraStream.getTracks().forEach((track) => track.stop());
    cameraStream = null;
    elements.camera.srcObject = null;
    elements.camera.classList.remove("visible");
    elements.cameraPlaceholder.hidden = false;
    elements.cameraButton.textContent = "Включить камеру";
    elements.cameraStatus.textContent = "Камера выключена";
    return;
  }
  if (!navigator.mediaDevices?.getUserMedia) {
    elements.cameraStatus.textContent = "Камера доступна только по HTTPS или на localhost.";
    return;
  }
  try {
    cameraStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: "environment" } },
      audio: false,
    });
    elements.camera.srcObject = cameraStream;
    await elements.camera.play();
    elements.camera.classList.add("visible");
    elements.cameraPlaceholder.hidden = true;
    elements.cameraButton.textContent = "Выключить камеру";
    elements.cameraStatus.textContent = "Предпросмотр работает; фигуры пока нужно расставить вручную.";
  } catch (error) {
    elements.cameraStatus.textContent = error.name === "NotAllowedError"
      ? "Нет разрешения на камеру. Разреши доступ в настройках браузера."
      : `Не удалось включить камеру: ${error.message}`;
  }
});

window.addEventListener("pagehide", () => {
  cameraStream?.getTracks().forEach((track) => track.stop());
});

renderPicker();
renderBoard();
elements.fen.value = START_FEN;
elements.turn.value = position.turn;
elements.castling.value = position.castling;
elements.enPassant.value = position.enPassant;

if ("serviceWorker" in navigator && location.protocol !== "file:") {
  navigator.serviceWorker.register("./sw.js").catch((error) => {
    console.warn("Offline app cache could not be registered:", error);
  });
}
