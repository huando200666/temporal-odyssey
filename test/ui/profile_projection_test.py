"""Execute the real read-only profile handler with an isolated query double.

No external dependencies, running server, credentials or player database required.
"""
import ast
import asyncio
import unittest
from datetime import datetime, timedelta
from pathlib import Path
from types import SimpleNamespace


class Field:
    def __eq__(self, value):
        return ("eq", value)

    def __ne__(self, value):
        return ("ne", value)

    def desc(self):
        return self


class Journal:
    user_id = event_id = entry_type = created_at = id = Field()


class Played:
    user_id = Field()


class Query:
    def __init__(self, rows):
        self.rows = rows

    def filter(self, *args):
        return self

    def order_by(self, *args):
        return self

    def limit(self, count):
        self.rows = self.rows[:count]
        return self

    def all(self):
        return self.rows


class ProfileProjectionTest(unittest.TestCase):
    def test_full_history_survives_preview_limit_and_replay(self):
        now = datetime(2026, 1, 1)
        rows = [SimpleNamespace(id=i, event_id="andvuong", entry_type="open", created_at=now + timedelta(days=i), title="", details="", category="myth", year="", xp_delta=0) for i in range(80, 0, -1)]
        rows.append(SimpleNamespace(id=0, event_id="laclong", entry_type="complete", created_at=now, title="", details="", category="myth", year="", xp_delta=0))
        rows.append(SimpleNamespace(id=-1, event_id="andvuong", entry_type="complete", created_at=now - timedelta(days=1), title="", details="", category="myth", year="", xp_delta=0))

        def query(*fields):
            if fields == (Played,):
                return Query([SimpleNamespace(category="myth", count=90)])
            if fields == (Journal,):
                return Query(rows[:])
            return Query([(r.event_id, r.entry_type, r.created_at) for r in rows])

        db = SimpleNamespace(query=query)  # No commit, delete or update APIs exist.
        tree = ast.parse((Path(__file__).resolve().parents[2] / "main.py").read_text(encoding="utf-8"))
        handler = next(node for node in tree.body if isinstance(node, ast.AsyncFunctionDef) and node.name == "get_profile")
        handler.decorator_list = []
        module = ast.fix_missing_locations(ast.Module(body=[handler], type_ignores=[]))
        namespace = dict(User=object, Session=object, Depends=lambda value: None, get_current_user=None, get_db=None, JournalEntry=Journal, PlayedCount=Played, ProfileResponse=lambda **kwargs: SimpleNamespace(**kwargs))
        exec(compile(module, "main.py:get_profile", "exec"), namespace)
        user = SimpleNamespace(id=1, username="isolated-test", xp=351, free_left=2, is_admin=False)
        result = asyncio.run(namespace["get_profile"](user=user, db=db))
        self.assertEqual(len(result.journal), 60)
        self.assertTrue(result.event_progress["laclong"]["completed"])
        self.assertTrue(result.event_progress["andvuong"]["completed"])
        self.assertEqual(result.event_progress["andvuong"]["lastType"], "open")
        self.assertEqual(result.played, {"myth": 90})
        self.assertEqual((result.xp, result.free_left), (351, 2))


if __name__ == "__main__":
    unittest.main()
