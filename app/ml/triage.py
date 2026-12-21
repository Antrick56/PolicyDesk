"""Ticket triage: predict which team should handle a ticket.

A small classic ML model: cheaper, faster and easier to test than an LLM.
"""

import csv
import hashlib
import hmac
import json
from functools import lru_cache
from pathlib import Path

import joblib
import sklearn
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline, make_pipeline

from app.evaluation import precision_recall_f1

MIN_MACRO_F1 = 0.75
REVIEW_BELOW = 0.4


def load_rows(path: Path) -> tuple[list[str], list[str]]:
    """Read ticket text and category rows from a UTF-8 CSV file."""
    with path.open(encoding="utf-8", newline="") as handle:
        reader = csv.DictReader(handle)
        if not reader.fieldnames or not {"text", "category"}.issubset(reader.fieldnames):
            raise ValueError(f"{path} must contain 'text' and 'category' columns.")
        rows = list(reader)
    if not rows:
        raise ValueError(f"{path} contains no rows.")
    texts: list[str] = []
    labels: list[str] = []
    for index, row in enumerate(rows, start=2):
        text = row.get("text")
        category = row.get("category")
        if text is None or category is None or not text.strip() or not category.strip():
            raise ValueError(f"{path} line {index} has missing text or category.")
        texts.append(text)
        labels.append(category)
    return texts, labels


def build_pipeline() -> Pipeline:
    # Character n-grams (3 to 5) cope with unseen wording better than whole words here.
    return make_pipeline(
        TfidfVectorizer(analyzer="char_wb", ngram_range=(3, 5), sublinear_tf=True),
        LogisticRegression(C=5, max_iter=2000),
    )


def _score(truth: list[str], guesses: list[str]) -> dict:
    classes = sorted(set(truth))
    per_class = {}
    for label in classes:
        precision, recall, f1 = precision_recall_f1(truth, guesses, label)
        per_class[label] = {
            "precision": round(precision, 3),
            "recall": round(recall, 3),
            "f1": round(f1, 3),
        }
    pairs = list(zip(truth, guesses, strict=True))
    return {
        "rows": len(truth),
        "accuracy": round(sum(t == g for t, g in pairs) / len(truth), 3),
        "macro_f1": round(sum(c["f1"] for c in per_class.values()) / len(classes), 3),
        "per_class": per_class,
        "classes": classes,
        "confusion": [
            [sum(t == a and g == b for t, g in pairs) for b in classes] for a in classes
        ],
    }


def train(data: Path, holdout: Path, out: Path, seed: int = 42) -> dict:
    """Train on generated rows. Judge on hand-written rows the model never saw."""
    texts, labels = load_rows(data)
    new_x, new_y = load_rows(holdout)
    overlap = set(texts) & set(new_x)
    if overlap:
        raise ValueError(
            f"Data leakage detected: {len(overlap)} holdout row(s) exist in training data."
        )

    # A random split of similar sentences looks great and is diagnostic only.
    train_x, test_x, train_y, test_y = train_test_split(
        texts, labels, test_size=0.25, random_state=seed, stratify=labels
    )
    split_model = build_pipeline().fit(train_x, train_y)
    random_split = _score(test_y, [str(g) for g in split_model.predict(test_x)])

    model = build_pipeline().fit(texts, labels)
    honest = _score(new_y, [str(g) for g in model.predict(new_x)])
    baseline = max(new_y.count(c) for c in set(new_y)) / len(new_y)
    report = {
        "training_rows": len(texts),
        "seed": seed,
        "data_sha256": hashlib.sha256(data.read_bytes()).hexdigest(),
        "holdout_sha256": hashlib.sha256(holdout.read_bytes()).hexdigest(),
        "sklearn": sklearn.__version__,
        "model_config": {
            "analyzer": "char_wb",
            "ngram_range": [3, 5],
            "sublinear_tf": True,
            "C": 5,
            "max_iter": 2000,
            "min_macro_f1": MIN_MACRO_F1,
            "review_below": REVIEW_BELOW,
        },
        "random_split": random_split,
        "holdout": honest,
        "baseline_accuracy": round(baseline, 3),
        "promoted": honest["macro_f1"] >= MIN_MACRO_F1 and honest["accuracy"] > baseline,
    }
    if report["promoted"]:
        out.mkdir(parents=True, exist_ok=True)
        model_file = out / "triage.joblib"
        joblib.dump(model, model_file)
        report["model_sha256"] = hashlib.sha256(model_file.read_bytes()).hexdigest()
        (out / "model_card.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    return report


class Triage:
    def __init__(self, folder: Path):
        card_file = folder / "model_card.json"
        file = folder / "triage.joblib"
        if not card_file.exists() or not file.exists():
            raise RuntimeError("The model file or model card is missing.")
        card = json.loads(card_file.read_text(encoding="utf-8"))
        expected_hash = card.get("model_sha256")
        if not isinstance(expected_hash, str) or not expected_hash:
            raise RuntimeError("The model card is missing a valid model_sha256 hash.")
        # joblib files can run code when loaded: verify SHA-256 before deserializing.
        actual_hash = hashlib.sha256(file.read_bytes()).hexdigest()
        if not hmac.compare_digest(actual_hash, expected_hash):
            raise RuntimeError("The model file does not match its model card.")
        self.model = joblib.load(file)

    def predict(self, text: str) -> tuple[str, float]:
        scores = self.model.predict_proba([text])[0]
        best = int(scores.argmax())
        confidence = float(scores[best])
        if confidence < REVIEW_BELOW:
            return "needs_review", confidence  # a person decides
        return str(self.model.classes_[best]), confidence


@lru_cache(maxsize=4)
def load_triage(folder: str = "var/model") -> Triage | None:
    """None if no model has been trained: tickets then go to a person."""
    path = Path(folder)
    return Triage(path) if (path / "model_card.json").exists() else None
