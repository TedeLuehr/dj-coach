"""Serve the DJ coach on localhost only, without browser caching."""

import http.server
from functools import partial
from pathlib import Path

PORT = 8125


class NoCacheHandler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self) -> None:
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


class Server(http.server.ThreadingHTTPServer):
    # The default of 5 resets connections when the browser loads all modules at once.
    request_queue_size = 128


if __name__ == "__main__":
    handler = partial(NoCacheHandler, directory=str(Path(__file__).parent))
    with Server(("127.0.0.1", PORT), handler) as server:
        print(f"DJ-Coach: http://localhost:{PORT}  (Beenden mit Ctrl+C)")
        server.serve_forever()
