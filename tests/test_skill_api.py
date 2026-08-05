from __future__ import annotations

from unittest import TestCase
from unittest.mock import patch

from app.main import get_skill


class SkillApiTests(TestCase):
    def test_get_skill_returns_decoded_review_sessions(self) -> None:
        # Given: SQLite session rows contain JSON-encoded persistence fields.
        stored_session = {
            "id": 7,
            "status": "进行中",
            "transcript": '[{"role":"ai","content":"review prompt"}]',
        }
        decoded_session = {
            "id": 7,
            "status": "进行中",
            "transcript": [{"role": "ai", "content": "review prompt"}],
        }

        # When: the skill detail API response is assembled.
        with (
            patch("app.main.db.get_skill", return_value={"id": 1, "name": "Raft"}),
            patch("app.main.db.list_cards", return_value=[]),
            patch("app.main.db.list_sessions", return_value=[stored_session]),
            patch("app.main.db.get_session", return_value=decoded_session),
        ):
            response = get_skill(1)

        # Then: browser consumers receive an array, not serialized JSON text.
        self.assertEqual(response["sessions"], [decoded_session])
