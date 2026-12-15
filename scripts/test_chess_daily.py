"""Checks the Daily Board: puzzle answers, the day cycle, and the endpoints.

    python scripts/test_chess_daily.py
"""
import os
import sys
from datetime import date, timedelta

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import chess  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app import chess_daily, main  # noqa: E402

failed = 0


def check(name, ok, detail=""):
    global failed
    if not ok:
        failed += 1
    print(f"{'ok  ' if ok else 'FAIL'} {name}{'  ' + detail if detail else ''}")


FENS = [
    "6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1",
    "r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4",
    "rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2",
    "6rk/6pp/8/6N1/8/8/8/7K w - - 0 1",
    "7k/8/6K1/8/8/8/8/R7 w - - 0 1",
]

# Each puzzle has exactly one mating move, and the stored hash accepts it and nothing else.
for i, fen in enumerate(FENS):
    b = chess.Board(fen)
    mates = []
    for m in b.legal_moves:
        b.push(m)
        if b.is_checkmate():
            mates.append(m.uci())
        b.pop()
    check(f"puzzle {i} has one mating move", len(mates) == 1, str(mates))
    if len(mates) == 1:
        check(f"puzzle {i} answer gives letter {chess_daily.LETTERS[i]}", chess_daily.check(i, mates[0]) == chess_daily.LETTERS[i])
        wrong = [m.uci() for m in chess.Board(fen).legal_moves if m.uci() != mates[0]][0]
        check(f"puzzle {i} rejects a wrong move", chess_daily.check(i, wrong) is None)
check("letters spell RETRO", chess_daily.LETTERS == "RETRO")
check("bad index rejected", chess_daily.check(9, "a1a8") is None)

# Day cycle
S = chess_daily.START
idx = lambda n: chess_daily.today_index(S + timedelta(days=n))[1]
check("day 0 is puzzle 0, day 3 is puzzle 3, day 5 wraps to 0", (idx(0), idx(3), idx(5)) == (0, 3, 0))
check("before the start date stays on puzzle 0", idx(-300) == 0)

# Endpoints, with the date pinned to puzzle 0 and then puzzle 1
client = TestClient(main.app)
main._toronto_today = lambda: chess_daily.START
r = client.get("/api/chess/daily")
check("GET today gives puzzle 0", r.status_code == 200 and r.json() == {"day": 0, "index": 0}, r.text)
r = client.post("/api/chess/daily", json={"index": 0, "move": "a1a8"})
check("correct move returns letter R", r.status_code == 200 and r.json() == {"ok": True, "letter": "R"}, r.text)
r = client.post("/api/chess/daily", json={"index": 0, "move": "a1a7"})
check("wrong move returns ok false with no letter", r.json() == {"ok": False}, r.text)
r = client.post("/api/chess/daily", json={"index": 1, "move": "h5f7"})
check("another day's puzzle is refused", r.status_code == 400, str(r.status_code))
r = client.post("/api/chess/daily", json={"index": 0, "move": "zz"})
check("short move fails validation", r.status_code == 422)

print("\nall Daily Board checks passed" if not failed else f"\n{failed} failed")
sys.exit(1 if failed else 0)
