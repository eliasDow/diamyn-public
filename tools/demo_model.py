"""Nearest-neighbor classifier for requests about the two rows in quarterly.pptx."""

import json
import re
from math import sqrt

REVENUE = "Revenue"
MARGIN = "Operating margin"
EXAMPLES = {
    (REVENUE,): ("revenue", "sales", "top line", "turnover"),
    (MARGIN,): (
        "operating margin",
        "margin",
        "profit margin",
        "operating profitability",
    ),
    (REVENUE, MARGIN): ("both", "everything", "all figures", "whole table", "all"),
}


def trigrams(text: str) -> set[str]:
    padded = f" {text} "
    return {padded[i : i + 3] for i in range(len(padded) - 2)}


def classify(instruction: str) -> list[str]:
    """Match short metric names, including minor typos. Abstain on weak matches."""
    text = instruction.lower().replace("’", "'")
    if re.search(
        r"\b(not|except|exclude|ignore|skip|don't|without|leave|keep)\b|\d",
        text.replace("2025", ""),
    ):
        return []
    requested = []
    for part in re.split(r"\band\b|[,&+]", text):
        phrase = re.sub(
            r"\b(update|show|change|refresh|fix|replace|please|the|my|our|only|for|from|2025|csv|source|report)\b",
            "",
            part,
        )
        features = trigrams(" ".join(re.findall(r"[a-z]+", phrase)))
        if not features:
            continue
        scores = []
        for labels, examples in EXAMPLES.items():
            for example in examples:
                other = trigrams(example)
                score = len(features & other) / sqrt(len(features) * len(other))
                scores.append((score, labels))
        score, labels = max(scores)
        if score < 0.6:
            return []
        requested.extend(labels)
    return list(dict.fromkeys(requested))


def csv_values(evidence: dict) -> dict:
    """Join the two columns by source row, independent of the slide's row order."""
    cells = {item["location"]: (ref, item["text"]) for ref, item in evidence.items()}
    values = {}
    for address, (_, label) in cells.items():
        if address.endswith("C1"):
            value = cells.get(address.removesuffix("C1") + "C2")
            if value:
                values[label] = value
    return values


class TableModel:
    """Search for requested metrics, then propose only figures found in the CSV."""

    def generate(self, *, instruction: str, context: str, schema: dict) -> str:
        state = json.loads(context)
        request = state["request"]
        targets = classify(request["instruction"])
        if not targets:
            return json.dumps(
                {
                    "questions": [
                        "Which rows should I update? Try revenue, operating margin, or both."
                    ]
                }
            )

        values = csv_values(state["evidence"])
        searched = {item["search"] for item in state["searches"]}
        if state["turns_remaining"]:
            for label in targets:
                if label in values or label in searched:
                    continue
                # Try the user's wording first if a second lookup is available.
                term = label
                if len(targets) == 1 and not searched:
                    term = next(
                        (
                            word
                            for word in EXAMPLES[(label,)]
                            if word in request["instruction"].lower()
                        ),
                        label,
                    ).capitalize()
                return json.dumps(
                    {"search": term, "source_ids": list(state["sources"])}
                )

        [shape] = request["shapes"]
        edits, questions = [], []
        for row, (metric, _) in enumerate(shape["cells"][1:], 1):
            if metric not in targets:
                continue
            if metric not in values:
                questions.append(
                    f"What is the 2025 figure for {metric.lower()}? Fill in the missing source cell."
                )
                continue
            ref, text = values[metric]
            edits.append(
                {
                    "kind": "cell",
                    "slide_id": shape["slide_id"],
                    "shape_id": shape["shape_id"],
                    "row": row,
                    "column": 1,
                    "replacement": {"value": text, "evidence_ids": [ref]},
                }
            )
        return json.dumps({"edits": edits, "questions": questions})
