"""Servidor local para la demo de TinyASR.

Hace falta un servidor HTTP porque:
- fetch() y WebAssembly no funcionan abriendo index.html con file://
- el micrófono (getUserMedia) solo está permitido en localhost o HTTPS
"""

from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

PUERTO = 8080


class Handler(SimpleHTTPRequestHandler):
    extensions_map = {
        **SimpleHTTPRequestHandler.extensions_map,
        ".wasm": "application/wasm",
        ".js": "text/javascript",
        ".gz": "application/gzip",
    }


if __name__ == "__main__":
    servidor = ThreadingHTTPServer(("127.0.0.1", PUERTO), Handler)
    print(f"Abre http://127.0.0.1:{PUERTO} en el navegador")
    print("Pulsa Ctrl+C para detener el servidor")
    servidor.serve_forever()
