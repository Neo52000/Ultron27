import os
from http.server import BaseHTTPRequestHandler


class H(BaseHTTPRequestHandler):
    def do_GET(self):
        # ruleid: http-request-to-filesystem-path
        open(self.path)
        name = self.headers.get("X-File")
        # ruleid: http-request-to-filesystem-path
        os.path.join("/data", name)
        # ok: http-request-to-filesystem-path
        open(os.path.join(os.path.dirname(__file__), "model.onnx"), "rb")
