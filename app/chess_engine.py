"""Stockfish on the server, for the two top chess tiers (Professor Dad and Robo-Grandpa).

Stockfish is GPL-licensed. It only runs here on the server and is never sent to a phone or
browser, so the app itself stays MIT. Set STOCKFISH_PATH, or install `stockfish` on the PATH.
"""

from __future__ import annotations

import logging
import os
import shutil
import threading

import chess
import chess.engine

log = logging.getLogger("robodad.chess")

STOCKFISH_PATH = (os.getenv("STOCKFISH_PATH", "").strip() or shutil.which("stockfish") or "")

# Professor Dad is held near 1800 Elo; Robo-Grandpa plays at full strength.
LEVELS = {
    "professor": {"limit": True, "elo": 1800, "seconds": 1.0},
    "grandpa": {"limit": False, "elo": None, "seconds": 2.0},
}

_lock = threading.Lock()          # one engine process, one search at a time
_engine: chess.engine.SimpleEngine | None = None


class EngineUnavailable(Exception):
    """Stockfish is not installed or has crashed."""


def _start() -> chess.engine.SimpleEngine:
    global _engine
    if _engine is None:
        if not STOCKFISH_PATH:
            raise EngineUnavailable("no stockfish binary")
        _engine = chess.engine.SimpleEngine.popen_uci(STOCKFISH_PATH)
        _engine.configure({"Threads": 1, "Hash": 32})
    return _engine


def _stop() -> None:
    global _engine
    if _engine is not None:
        try:
            _engine.quit()
        except Exception:  # the process may already be gone
            pass
    _engine = None


def best_move(fen: str, level: str) -> str:
    """Return the engine's move in UCI form (e.g. "e2e4") for a position.

    Raises ValueError for a bad or finished position, and EngineUnavailable if Stockfish can't run.
    """
    cfg = LEVELS.get(level)
    if cfg is None:
        raise ValueError("unknown level")
    board = chess.Board(fen)                       # ValueError on a bad FEN
    if board.is_game_over(claim_draw=True):
        raise ValueError("game is over")
    with _lock:
        try:
            engine = _start()
            if cfg["limit"]:
                engine.configure({"UCI_LimitStrength": True, "UCI_Elo": cfg["elo"]})
            else:
                engine.configure({"UCI_LimitStrength": False})
            result = engine.play(board, chess.engine.Limit(time=cfg["seconds"]))
        except (chess.engine.EngineError, OSError) as exc:
            log.warning("stockfish failed: %s", exc)
            _stop()
            raise EngineUnavailable(str(exc)) from exc
    if result.move is None:
        raise EngineUnavailable("no move returned")
    return result.move.uci()


# ---------------------------------------------------------------- after the game: the move that cost you most
MAX_PLIES = 200
WORTH_SHOWING = 90            # centipawns: smaller slips aren't worth a talking-to
_VALUE = {chess.PAWN: 1, chess.KNIGHT: 3, chess.BISHOP: 3, chess.ROOK: 5, chess.QUEEN: 9}


def _material(board: chess.Board) -> int:
    """White's material minus Black's, in pawns."""
    return sum(v * (len(board.pieces(p, chess.WHITE)) - len(board.pieces(p, chess.BLACK))) for p, v in _VALUE.items())


def _look(board: chess.Board, seconds: float) -> tuple[int, int | None, list[chess.Move]]:
    """(score for White in centipawns, held to +/-1000; mate in n for White or None; the best line)."""
    if board.is_checkmate():
        return (-1000 if board.turn == chess.WHITE else 1000), None, []
    if board.is_game_over():
        return 0, None, []
    with _lock:                                    # one position at a time, so live games are never kept waiting long
        try:
            engine = _start()
            engine.configure({"UCI_LimitStrength": False})
            info = engine.analyse(board, chess.engine.Limit(time=seconds))
        except (chess.engine.EngineError, OSError) as exc:
            log.warning("stockfish failed: %s", exc)
            _stop()
            raise EngineUnavailable(str(exc)) from exc
    score = info["score"].white()
    return max(-1000, min(1000, score.score(mate_score=100000))), score.mate(), list(info.get("pv", []))


def worst_move(sans: list[str]) -> dict | None:
    """The player's (White's) costliest move in a finished game, checked by Stockfish, or None for a clean game.

    Raises ValueError if the moves aren't a legal game, and EngineUnavailable if Stockfish can't run.
    """
    if not 2 <= len(sans) <= MAX_PLIES:
        raise ValueError("bad game length")
    board, boards, moves = chess.Board(), [chess.Board()], []
    for san in sans:
        moves.append(board.push_san(san))          # ValueError on an illegal or garbled move
        boards.append(board.copy(stack=False))
    each = min(0.05, 3.0 / len(boards))
    quick = [_look(b, each)[0] for b in boards]
    mine = sorted(range(0, len(moves), 2), key=lambda i: quick[i + 1] - quick[i])[:3]
    worst = None
    for i in mine:                                 # look harder at the three suspects before blaming anyone
        before, _, line = _look(boards[i], 0.3)
        after, mate, reply = _look(boards[i + 1], 0.3)
        loss = before - after
        if not line or line[0] == moves[i] or loss < WORTH_SHOWING or (worst and loss <= worst["loss"]):
            continue
        end = boards[i + 1].copy()
        replies = []
        for m in reply[:4]:
            replies.append(end.san(m))
            end.push(m)
        worst = {
            "number": i // 2 + 1, "played": sans[i], "better": boards[i].san(line[0]), "reply": replies[0] if replies else "",
            "loss": loss, "mate_in": -mate if mate is not None and mate < 0 else None,
            "material": max(0, _material(boards[i]) - _material(end)),
            "fen": boards[i].fen(), "played_uci": moves[i].uci(), "better_uci": line[0].uci(),
        }
    return worst
