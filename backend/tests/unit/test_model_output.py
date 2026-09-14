import pytest

from services.model_output import ModelOutputError, parse_json_object


def test_accepts_complete_json_and_fenced_json():
    assert parse_json_object('{"updates": []}') == {"updates": []}
    assert parse_json_object('```json\n{"value": "Revenue \\"quoted\\""}\n```') == {
        "value": 'Revenue "quoted"'
    }


@pytest.mark.parametrize(
    "response",
    [
        '{"updates": [',
        '{"value": "truncated',
        "```json\n{}",
        '{"value": 1, "value": 2}',
        '{"value": NaN}',
        '{"value": Infinity}',
        "[]",
        "null",
        "Here is the answer: {}",
        "{} {}",
    ],
)
def test_rejects_ambiguous_or_incomplete_output(response):
    with pytest.raises(ModelOutputError):
        parse_json_object(response)


def test_enforces_size_and_depth_limits():
    with pytest.raises(ModelOutputError):
        parse_json_object('{"value":"' + "x" * 1_000_000 + '"}')
    with pytest.raises(ModelOutputError):
        parse_json_object('{"value":' + "[" * 40 + "0" + "]" * 40 + "}")
