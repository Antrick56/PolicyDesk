"""Hide personal details before text is stored or sent to a model.

Limitations of regex masking: this module masks only four fixed syntactic
patterns (email addresses, PAN identifiers, 12-digit ID numbers, and Indian
+91/10-digit mobile numbers). It does not detect free-text person names,
postal addresses, passport/bank account formats, or obfuscated/spaced numbers.
"""

import re

PATTERNS = [
    ("EMAIL", re.compile(r"[\w.+-]+@[\w-]+\.[\w.-]*\w")),
    ("PAN", re.compile(r"\b[A-Z]{5}[0-9]{4}[A-Z]\b")),
    ("ID_NUMBER", re.compile(r"\b\d{4}[ -]?\d{4}[ -]?\d{4}\b")),  # 12-digit ID shape
    ("PHONE", re.compile(r"(?<!\d)(?:\+91[ -]?)?[6-9]\d{4}[ -]?\d{5}(?!\d)")),
]


def mask_pii(text: str) -> tuple[str, dict[str, int]]:
    """Return the masked text and how many of each kind were hidden."""
    found: dict[str, int] = {}
    for label, pattern in PATTERNS:
        text, count = pattern.subn(f"[{label}]", text)
        if count:
            found[label] = count
    return text, found
