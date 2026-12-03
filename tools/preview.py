#!/usr/bin/env python3
"""Serve the static customer frontend without duplicating the shared food assets."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
class Handler(SimpleHTTPRequestHandler):
    def translate_path(self,path):
        raw=path.split('?',1)[0]
        folder=ROOT/'mobile' if raw.startswith('/assets/') and not raw.startswith('/assets/vendor/') else ROOT/'web'/'dist'
        previous=self.directory
        self.directory=str(folder)
        try:return super().translate_path(path)
        finally:self.directory=previous
if __name__=='__main__':
    print('Frontend: http://localhost:4173 · configure an API origin for account/order services')
    ThreadingHTTPServer(('127.0.0.1',4173),Handler).serve_forever()
