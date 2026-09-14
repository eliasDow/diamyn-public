"""Request decoding shared by HTTP adapters."""

from flask import request
from werkzeug.exceptions import BadRequest


def payload():
    value = (
        request.form.to_dict()
        if request.mimetype == "multipart/form-data"
        else request.get_json()
    )
    if not isinstance(value, dict):
        raise BadRequest("Expected a request object")
    return value
