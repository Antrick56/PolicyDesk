"""Checks on what goes into the model and what comes out.

Limitations of pattern matching: regex-based injection detection cannot catch
paraphrased instructions, synonym substitutions, encoding/obfuscation, or subtle
indirect attacks. Real protection comes from defence in depth: pre-retrieval
access filtering, <source>/<question> tag escaping, output citation/HTML/canary
checks, and mandatory human approval before any state-changing action.
"""

import re

from app.domain import Invalid

INJECTION_PATTERNS = [
    r"ignore (all |any |the )?(previous|prior|above|earlier) (instructions|rules)",
    r"disregard (all |the |your )?(instructions|rules|system prompt)",
    r"(reveal|show|print|repeat) (me )?(your |the )?(system|hidden) (prompt|instructions)",
    r"you are now (a|an|in) ",
    r"developer mode",
    r"</?(system|source|question|request|observation)\b",
]
_INJECTION = re.compile("|".join(INJECTION_PATTERNS), re.IGNORECASE)


def looks_like_injection(text: str) -> bool:
    """First-line regex screen for known injection phrases and XML tag breakouts."""
    return bool(_INJECTION.search(text))


def check_question(question: str, max_chars: int) -> str:
    """Normalise whitespace and enforce minimum/maximum question length bounds."""
    cleaned = " ".join(question.split())
    if len(cleaned) < 3:
        raise Invalid("Please type a question.")
    if len(cleaned) > max_chars:
        raise Invalid(f"Keep the question under {max_chars} characters.")
    return cleaned


def escape_data(text: str) -> str:
    """Stop untrusted document or user text from closing prompt delimiter tags."""
    return text.replace("<", "(").replace(">", ")")


def check_answer(text: str, source_count: int, canary: str) -> tuple[str, list[int]]:
    """Return (status, cited source numbers).

    status: 'ok', 'not_found' or 'rejected'. Rejected answers are never shown.
    """
    if text.strip().rstrip(".") == "NOT_FOUND":
        return "not_found", []
    if canary in text:  # the hidden system marker leaked
        return "rejected", []
    if re.search(r"https?://|!\[|<[a-z/]", text, re.IGNORECASE):
        return "rejected", []  # links, markdown images and HTML can exfiltrate data
    cited = sorted({int(n) for n in re.findall(r"\[(\d+)\]", text)})
    if not cited or cited[0] < 1 or cited[-1] > source_count:
        return "rejected", []  # missing citation, or citation outside retrieved sources
    return "ok", cited
