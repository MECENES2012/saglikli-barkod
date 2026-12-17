# -*- coding: utf-8 -*-
"""
Yerel HTTPS sertifikası üretir (telefonla kamera denemesi için).

Kamera erişimi tarayıcı güvenlik kuralları gereği yalnızca güvenli bağlamda
(https:// veya http://localhost) verilir. Telefondan `http://<ip>:8000`
açılırsa kamera API'si hiç görünmez. Bu betik, bilgisayarın yerel IP'sini de
içeren bir öz-imzalı sertifika üretir; telefon tarayıcısı ilk açılışta
“Gelişmiş → Yine de devam et” demenizi ister.

Çalıştırma:  python dev/make_cert.py
Çıktı:       certs/cert.pem, certs/key.pem
"""
import ipaddress
import os
import socket
from datetime import datetime, timedelta, timezone

from cryptography import x509
from cryptography.x509.oid import NameOID
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import rsa

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(BASE, "certs")


def lan_ips():
    """Makinenin yerel IPv4 adreslerini toplar (127.0.0.1 hariç)."""
    ips = set()
    try:
        hostname = socket.gethostname()
        for info in socket.getaddrinfo(hostname, None, socket.AF_INET):
            ips.add(info[4][0])
    except OSError:
        pass
    # Dış arama gerektirmeden yerel arayüzü bulmak için
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("8.8.8.8", 80))
        ips.add(s.getsockname()[0])
        s.close()
    except OSError:
        pass
    return sorted(i for i in ips if not i.startswith("127."))


def main():
    os.makedirs(OUT, exist_ok=True)
    cert_path = os.path.join(OUT, "cert.pem")
    key_path = os.path.join(OUT, "key.pem")

    if os.path.exists(cert_path) and os.path.exists(key_path):
        print("Sertifika zaten var: %s" % cert_path)
        print("Yenilemek için dosyaları silip tekrar çalıştırın.")
        return

    hostname = socket.gethostname()
    ips = lan_ips()

    print("Ad      : %s" % hostname)
    print("IP'ler  : %s" % (", ".join(ips) if ips else "bulunamadı"))

    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)

    subject = x509.Name([
        x509.NameAttribute(NameOID.COMMON_NAME, "saglikli-barkod.local"),
        x509.NameAttribute(NameOID.ORGANIZATION_NAME, "Saglikli Barkod (yerel test)"),
    ])

    sans = [x509.DNSName("localhost"), x509.DNSName(hostname),
            x509.IPAddress(ipaddress.ip_address("127.0.0.1")),
            x509.IPAddress(ipaddress.ip_address("::1"))]
    for ip in ips:
        try:
            sans.append(x509.IPAddress(ipaddress.ip_address(ip)))
        except ValueError:
            pass

    now = datetime.now(timezone.utc)
    cert = (
        x509.CertificateBuilder()
        .subject_name(subject)
        .issuer_name(subject)
        .public_key(key.public_key())
        .serial_number(x509.random_serial_number())
        .not_valid_before(now - timedelta(days=1))
        .not_valid_after(now + timedelta(days=825))
        .add_extension(x509.SubjectAlternativeName(sans), critical=False)
        .add_extension(
            x509.BasicConstraints(ca=False, path_length=None), critical=True)
        .add_extension(
            x509.KeyUsage(digital_signature=True, key_encipherment=True,
                          content_commitment=False, data_encipherment=False,
                          key_agreement=False, key_cert_sign=False,
                          crl_sign=False, encipher_only=False,
                          decipher_only=False), critical=True)
        .add_extension(
            x509.ExtendedKeyUsage([x509.oid.ExtendedKeyUsageOID.SERVER_AUTH]),
            critical=False)
        .sign(key, hashes.SHA256())
    )

    with open(key_path, "wb") as f:
        f.write(key.private_bytes(
            encoding=serialization.Encoding.PEM,
            format=serialization.PrivateFormat.TraditionalOpenSSL,
            encryption_algorithm=serialization.NoEncryption()))
    os.chmod(key_path, 0o600)

    with open(cert_path, "wb") as f:
        f.write(cert.public_bytes(serialization.Encoding.PEM))

    print("Yazıldı: %s" % cert_path)
    print("         %s" % key_path)
    print("\nTelefonla kullanım:")
    print("  1) python server.py --https")
    print("  2) Telefonda: https://%s:8443" % (ips[0] if ips else "<bilgisayar-ip>"))
    print("  3) Uyarı ekranında “Gelişmiş -> Yine de devam et” deyin.")


if __name__ == "__main__":
    main()
