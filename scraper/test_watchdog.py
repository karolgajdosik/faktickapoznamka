"""Missing final votes are found from the collection of laws; complete days are fine."""
from zakony_hlasovania import missing_finals

vote = lambda d, t="Hlasovanie o návrhu zákona ako o celku.", ok=True: {"title": t, "detail": None, "passed": ok, "datetime": d + "T10:00:00+01:00"}  # noqa: E731
laws = {"1": {"schvaleny": "2026-12-08"}, "2": {"schvaleny": "2026-12-08"}, "3": {"schvaleny": "2026-12-15"}, "4": {}}
assert missing_finals(laws, [vote("2026-12-08"), vote("2026-12-08"), vote("2026-12-15")]) == []
assert missing_finals(laws, [vote("2026-12-08"), vote("2026-12-08", ok=False), vote("2026-12-15", "Procedurálny návrh")]) == [("2026-12-08", 2, 1), ("2026-12-15", 1, 0)]
print("watchdog: OK")
