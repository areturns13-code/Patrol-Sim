#!/usr/bin/env python3
"""Patrol Sim vehicle database API — Python stdlib. Port 8942."""
import json, os
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from urllib.parse import urlparse, parse_qs

DB_PATH = Path(os.environ.get("VEHICLES_JSON", Path(__file__).resolve().parents[2] / "vehicles.json"))
DB = json.loads(DB_PATH.read_text())

def filter_vehicles(dept=None, category=None):
    return [v for v in DB["vehicles"]
            if (not dept or v["dept"] == dept) and (not category or v["category"] == category)]

def route(path, query):
    if path == "/health":
        return 200, {"ok": True, "service": "patrol-vehicles", "language": "python",
                     "vehicles": len(DB["vehicles"])}
    if path == "/vehicles":
        return 200, {"vehicles": filter_vehicles(query.get("dept", [None])[0],
                                                  query.get("category", [None])[0])}
    if path.startswith("/vehicles/"):
        vid = path[len("/vehicles/"):]
        for v in DB["vehicles"]:
            if v["id"] == vid:
                return 200, v
        return 404, {"error": "vehicle not found"}
    if path == "/categories":
        return 200, {"categories": DB["categories"]}
    if path == "/departments":
        return 200, {"departments": DB["departments"]}
    return 404, {"error": "not found",
                 "routes": ["/health", "/vehicles", "/vehicles/:id", "/categories", "/departments"]}

class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        u = urlparse(self.path)
        status, body = route(u.path, parse_qs(u.query))
        data = json.dumps(body).encode()
        self.send_response(status)
        self.send_header("content-type", "application/json")
        self.send_header("access-control-allow-origin", "*")
        self.send_header("content-length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)
    def log_message(self, *args):
        pass

if __name__ == "__main__":
    port = int(os.environ.get("PORT", "8942"))
    print(f"patrol-vehicles python :{port} ({len(DB['vehicles'])} vehicles)")
    HTTPServer(("0.0.0.0", port), Handler).serve_forever()
