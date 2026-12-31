"""Laws of the collection (Slov-Lex) against our final votes: a day with more laws than passed votes means missing votes."""
from collections import Counter


def is_final(v: dict) -> bool:
    text = f"{v.get('title') or ''} {v.get('detail') or ''}"
    return bool(v.get("passed")) and ("ako celku" in text or "ako o celku" in text)


def missing_finals(laws: dict, votes: list[dict]) -> list[tuple[str, int, int]]:
    """[(day, number of laws approved, number of passed final votes)] for days where votes are missing."""
    approved = Counter(x["schvaleny"] for x in laws.values() if x.get("schvaleny"))
    finals = Counter(v["datetime"][:10] for v in votes if is_final(v))
    return [(d, n, finals[d]) for d, n in sorted(approved.items()) if n > finals[d]]
