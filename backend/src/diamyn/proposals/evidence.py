"""Match proposed values against the cited passages for one selected shape."""

import re

from diamyn.proposals.models import EvidenceValue, Shape

# Match a whole amount. In particular, never start partway through -$1,200
# or end just before a decimal fraction, percent sign or closing parenthesis.
AMOUNT = re.compile(
    r"""
    (?<![\w.$€£+−(-]) (?<!\d,)
    (?P<open>\()?
    (?P<sign>[+−-]?)
    (?P<currency>[$€£]?)
    (?P<number> (?:\d{1,3}(?:,\d{3})+|\d+) (?:\.\d+)? )
    (?P<percent>%?)
    (?(open)\))
    (?!\w|[.,]\d|[%)])
    """,
    re.VERBOSE,
)


def compact_amounts(text: str) -> str:
    # PDFs can separate a sign or currency symbol from the following digits.
    text = re.sub(r"([($€£+−-])[^\S\n]+", r"\1", text)
    return re.sub(r"(?<=\d)[^\S\n]+([%)])", r"\1", text)


def digits(number: str) -> tuple[str, str]:
    # Match 120 to 120.00 without dropping significant digits or leading zeros.
    integer, _, fraction = number.replace(",", "").partition(".")
    return integer, fraction.rstrip("0")


def same_amount(left: re.Match, right: re.Match) -> bool:
    if left["currency"] and right["currency"] and left["currency"] != right["currency"]:
        return False
    return (
        digits(left["number"]) == digits(right["number"])
        and left["sign"] == right["sign"]
        and left["open"] == right["open"]
        and left["percent"] == right["percent"]
    )


def supported(value: str, passages: list[str]) -> bool:
    value = value.strip()
    if not value or not any(char.isalnum() for char in value):
        return False

    amount = AMOUNT.fullmatch(compact_amounts(value))
    if amount is None:
        # Labels and period names must appear verbatim.
        label = re.compile(r"(?<!\w)" + re.escape(value) + r"(?!\w)")
        return any(label.search(passage) for passage in passages)

    return any(
        same_amount(amount, match)
        for passage in passages
        for match in AMOUNT.finditer(compact_amounts(passage))
    )


# Keep period labels like Q1 and amounts with suffixes like $5M intact.
TEXT_TOKEN = re.compile(
    AMOUNT.pattern + r"|(?P<label>[\w$€£+−-]+(?:[.,]\w+)*%?)", re.VERBOSE
)


def figures(text: str):
    for token in TEXT_TOKEN.finditer(compact_amounts(text)):
        if token["number"]:
            yield (
                token["open"],
                token["sign"],
                token["currency"],
                digits(token["number"]),
                token["percent"],
            )
        elif any(char.isdigit() for char in token["label"]):
            yield token["label"]


def check_evidence(
    shape: Shape,
    value: EvidenceValue,
    allowed_sources: list[str],
    evidence: dict[str, dict[str, str]],
) -> None:
    passages = []
    for ref in value.evidence_ids:
        if ref not in evidence:
            raise ValueError("Proposal cites evidence outside this request")
        item = evidence[ref]
        if item["document_id"] == "presentation":
            if (
                shape.kind != "text"
                or ref != f"shape:{shape.slide_id}:{shape.shape_id}"
            ):
                raise ValueError(
                    "Presentation evidence must refer to the selected text"
                )
        elif item["document_id"] not in allowed_sources:
            raise ValueError("Evidence is not linked to this shape")
        passages.append(item["text"])

    if shape.kind == "text":
        if not value.value.strip():
            raise ValueError("Replacement text must not be empty")
        cited = {figure for passage in passages for figure in figures(passage)}
        if not cited.issuperset(figures(value.value)):
            raise ValueError(
                "A figure in the rewritten text is missing from its citations"
            )
    elif not supported(value.value, passages):
        raise ValueError("Proposed cell value is not present in cited source evidence")
