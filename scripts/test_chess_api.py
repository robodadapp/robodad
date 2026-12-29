"""Checks the server chess endpoint: bad input, finished games, a missing engine, and a real move.

    python scripts/test_chess_api.py

The real-move check needs Stockfish (set STOCKFISH_PATH or put `stockfish` on PATH) and is skipped without it.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import chess  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app import chess_engine  # noqa: E402
from app.main import _review_hits as chess_review_hits, app  # noqa: E402

START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"
FOOLS_MATE = "rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3"

failed = 0


def check(name, ok, detail=""):
    global failed
    if not ok:
        failed += 1
    print(f"{'ok  ' if ok else 'FAIL'} {name}{'  ' + detail if detail else ''}")


client = TestClient(app)


def move(fen, level):
    return client.post("/api/chess/move", json={"fen": fen, "level": level})


check("bad FEN is rejected", move("not a fen at all", "professor").status_code == 400)
check("finished game is rejected", move(FOOLS_MATE, "grandpa").status_code == 400)
check("unknown level is rejected", move(START, "wizard").status_code == 400)
check("oversized FEN is rejected by validation", move("x" * 500, "grandpa").status_code == 422)

# After a game: the move that cost you most
def review(*moves):
    chess_review_hits.clear()
    return client.post("/api/chess/review", json={"moves": list(moves)})


check("a garbled game is rejected", review("e4", "zz9").status_code == 400)
check("an illegal move is rejected", review("e4", "e5", "Ke3").status_code == 400)
check("a giant game is rejected by validation", review(*["e4"] * 201).status_code == 422)

# Missing engine: point at nothing and make sure no engine is cached from earlier tests.
saved = chess_engine.STOCKFISH_PATH
chess_engine.STOCKFISH_PATH = ""
chess_engine._stop()
r = move(START, "professor")
check("missing engine returns 503", r.status_code == 503, str(r.status_code))
check("missing engine: a review says so too", review("e4", "e5").status_code == 503)
chess_engine.STOCKFISH_PATH = saved

# Real engine move, if Stockfish is installed.
if chess_engine.STOCKFISH_PATH and os.path.exists(chess_engine.STOCKFISH_PATH):
    for level in ("professor", "grandpa"):
        r = move(START, level)
        ok = r.status_code == 200
        uci = r.json().get("move", "") if ok else ""
        legal = ok and chess.Move.from_uci(uci) in chess.Board(START).legal_moves
        check(f"{level} returns a legal move from the start", bool(legal), uci or str(r.status_code))
    r = review("f3", "e5", "g4", "Qh4#").json()
    check("fool's mate: g4 is the worst move", r.get("played") == "g4" and "checkmate in 1" in r.get("facts", "").replace("checkmate in 1.", "checkmate in 1"), str(r))
    r = review("e4", "e5", "Qh5", "Nc6", "Qxe5+", "Nxe5").json()
    check("a lost queen is the worst move, with its cost", r.get("played") == "Qxe5+" and "Nxe5" in r["facts"] and "8 points" in r["facts"], str(r))
    check("the better move is legal in that position", chess.Move.from_uci(r["better_uci"]) in chess.Board(r["fen"]).legal_moves, str(r))
    r = review("e4", "e5", "Nf3", "Nc6").json()
    check("a clean opening gets no telling-off", r == {"clean": True}, str(r))
    chess_engine._stop()
else:
    print("skip real engine move (no Stockfish found)")

print("\nall chess API checks passed" if not failed else f"\n{failed} failed")
sys.exit(1 if failed else 0)
