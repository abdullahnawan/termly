"""Vercel Python function: POST raw PDF bytes, get parser JSON back."""

from __future__ import annotations

import json
import os
import sys
import tempfile
from http.server import BaseHTTPRequestHandler

# Repo root is the parent of /api on Vercel.
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if ROOT not in sys.path:
    sys.path.insert(0, ROOT)

from parser.baseline import parse_pdf  # noqa: E402


class handler(BaseHTTPRequestHandler):
    def do_POST(self) -> None:  # noqa: N802
        length = int(self.headers.get("content-length", "0"))
        if length <= 0 or length > 20 * 1024 * 1024:
            self._json(400, {"error": "Send a PDF body under 20 MB."})
            return

        body = self.rfile.read(length)
        if not body.startswith(b"%PDF"):
            self._json(400, {"error": "Body is not a PDF."})
            return

        fd, path = tempfile.mkstemp(suffix=".pdf")
        try:
            with os.fdopen(fd, "wb") as handle:
                handle.write(body)
            result = parse_pdf(path)
            self._json(200, result)
        except Exception as exc:  # noqa: BLE001 — surface to the Next caller
            self._json(500, {"error": str(exc)[:500]})
        finally:
            try:
                os.unlink(path)
            except OSError:
                pass

    def log_message(self, format: str, *args) -> None:  # noqa: A003
        return

    def _json(self, status: int, payload: dict) -> None:
        raw = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("content-type", "application/json")
        self.send_header("content-length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)
