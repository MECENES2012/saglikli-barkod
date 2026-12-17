# -*- coding: utf-8 -*-
"""
Yerel test sunucusu.

Kamera ile barkod okuma, tarayıcı güvenlik kuralları gereği yalnızca
"güvenli bağlamda" (https:// veya http://localhost) çalışır.

Kullanım:
    python server.py                 # http://localhost:8000
    python server.py 9000            # http://localhost:9000
    python server.py --https         # https://localhost:8443  (telefon için)
    python server.py --https 9443    # https, özel port

Telefonla kamera denemesi:
    1) python server.py --https      (ilk çalıştırmada sertifika otomatik üretilir)
    2) Telefonda https://<bilgisayar-ip>:8443  açılır
    3) Uyarı ekranında “Gelişmiş → Yine de devam et” denir.
"""
import http.server
import os
import socketserver
import ssl
import sys

BASE = os.path.dirname(os.path.abspath(__file__))
CERT = os.path.join(BASE, "certs", "cert.pem")
KEY = os.path.join(BASE, "certs", "key.pem")

args = [a for a in sys.argv[1:]]
USE_HTTPS = "--https" in args
args = [a for a in args if a != "--https"]
PORT = int(args[0]) if args else (8443 if USE_HTTPS else 8000)


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=BASE, **kw)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store, must-revalidate")
        # Kamera ve ZXing için güvenli bağlamı zorlamayız; sadece bilgi amaçlı.
        super().end_headers()

    def log_message(self, fmt, *a):
        sys.stderr.write("[saglikli-barkod] %s\n" % (fmt % a))


class Server(socketserver.TCPServer):
    allow_reuse_address = True


def ensure_cert():
    if os.path.exists(CERT) and os.path.exists(KEY):
        return
    print("Sertifika bulunamadı, üretiliyor…")
    import subprocess
    rc = subprocess.call([sys.executable, os.path.join(BASE, "dev", "make_cert.py")])
    if rc != 0 or not (os.path.exists(CERT) and os.path.exists(KEY)):
        sys.exit("Sertifika üretilemedi. Önce `pip install cryptography` çalıştırın.")


if __name__ == "__main__":
    scheme = "https" if USE_HTTPS else "http"
    if USE_HTTPS:
        ensure_cert()

    with Server(("0.0.0.0", PORT), Handler) as httpd:
        if USE_HTTPS:
            ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
            ctx.load_cert_chain(certfile=CERT, keyfile=KEY)
            httpd.socket = ctx.wrap_socket(httpd.socket, server_side=True)

        print("=" * 60)
        print("  Sağlıklı Barkod — yerel sunucu çalışıyor")
        print("  Bilgisayar : %s://localhost:%d" % (scheme, PORT))
        if USE_HTTPS:
            print("  Telefon    : %s://<bilgisayar-ip>:%d" % (scheme, PORT))
            print("  (İlk açılışta “Gelişmiş -> Yine de devam et” deyin)")
        else:
            print("  Not: Telefonla kamera için  `python server.py --https`  kullanın.")
        print("  Durdur    : Ctrl+C")
        print("=" * 60)
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\nSunucu durduruldu.")
