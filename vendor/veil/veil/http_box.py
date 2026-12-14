"""Runs only in a disposable namespace. Contains no grading logic or target."""

from http.client import HTTPConnection
from http.server import BaseHTTPRequestHandler, HTTPServer
import json
import sys
from service import handle

items = []


class Endpoint(BaseHTTPRequestHandler):
    def request_one(self):
        data = self.rfile.read(int(self.headers["Content-Length"]))
        try:
            status, result = handle(self.command, self.path, json.loads(data), items)
            payload = json.dumps(result).encode() if result is not None else b""
            if status == 204 and payload:
                raise ValueError("Body with 204")
        except Exception:
            status, payload = 500, b""
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    do_GET = do_POST = do_PATCH = do_DELETE = request_one

    def log_message(self, *args):
        pass


with HTTPServer(("127.0.0.1", 0), Endpoint) as server:
    for request in sys.stdin:
        method, path, body = json.loads(request)
        with_connection = HTTPConnection(*server.server_address, timeout=1)
        with_connection.request(method, path, json.dumps(body))
        server.handle_request()
        response = with_connection.getresponse()
        data = response.read(32768)
        print(
            json.dumps([response.status, json.loads(data) if data else None]),
            flush=True,
        )
        with_connection.close()
