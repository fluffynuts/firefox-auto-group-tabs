#!/usr/bin/env python3
"""Serve a folder over plain HTTP and HTTPS at once, for trying port rules by hand.

A rule such as `localhost:443` should group https://localhost/ but not
http://localhost/ (which is port 80). The default ports, 80 and 443, need
privileges; pass --http-port and --https-port for unprivileged ones, but then
the two schemes are on different, non-default ports and the default-port
behaviour is not exercised.

HTTPS uses a throwaway self-signed certificate, so Firefox shows a warning
once per port: choose "Advanced" and accept the risk. The certificate and key
live in a temporary directory that is removed on exit.
"""
import argparse
import functools
import http.server
import shutil
import ssl
import subprocess
import sys
import tempfile
import threading
from pathlib import Path


def make_certificate(directory: Path) -> tuple[Path, Path]:
    if shutil.which("openssl") is None:
        sys.exit("openssl is required to create the self-signed certificate; please install it")
    cert, key = directory / "cert.pem", directory / "key.pem"
    subprocess.run(
        ["openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "7",
         "-keyout", str(key), "-out", str(cert), "-subj", "/CN=localhost",
         "-addext", "subjectAltName=DNS:localhost,IP:127.0.0.1"],
        check=True, capture_output=True)
    return cert, key


def serve(server: http.server.ThreadingHTTPServer, label: str) -> None:
    host, port = server.server_address[:2]
    print(f"{label}: {host}:{port}", flush=True)
    server.serve_forever()


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("folder", nargs="?", default=".", help="folder to serve (default: current folder)")
    parser.add_argument("--http-port", type=int, default=80)
    parser.add_argument("--https-port", type=int, default=443)
    parser.add_argument("--host", default="127.0.0.1", help="address to listen on (default: 127.0.0.1)")
    args = parser.parse_args()

    folder = Path(args.folder)
    if not folder.is_dir():
        sys.exit(f"{folder} is not a folder")
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(folder))

    with tempfile.TemporaryDirectory() as tmp:
        cert, key = make_certificate(Path(tmp))
        context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        context.load_cert_chain(cert, key)
        try:
            plain = http.server.ThreadingHTTPServer((args.host, args.http_port), handler)
            secure = http.server.ThreadingHTTPServer((args.host, args.https_port), handler)
        except PermissionError:
            sys.exit("Permission denied: ports below 1024 need root, or pass --http-port/--https-port")
        secure.socket = context.wrap_socket(secure.socket, server_side=True)
        threading.Thread(target=serve, args=(secure, "https"), daemon=True).start()
        print("Ctrl+C to stop", flush=True)
        try:
            serve(plain, "http")
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
