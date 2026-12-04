# Make the APK signing key during the GitHub build, so no key is stored in this
# public repo.
#
# With the repository secret APK_SIGN_SEED set (Settings > Secrets and
# variables > Actions), the key and certificate are derived from that secret
# and come out identical on every build, so a new APK installs as an update.
# Without it a random key is made: the app still builds, but each new version
# must be installed after uninstalling the old one.
#
#   python3 tools/apk_key.py OUT.p12        (reads APK_SIGN_SEED from the environment)
import datetime, hashlib, os, random, sys

from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from cryptography.hazmat.primitives.serialization import pkcs12
from cryptography.x509.oid import NameOID

out = sys.argv[1]
seed = os.environ.get("APK_SIGN_SEED", "")
rng = random.Random(hashlib.sha256(("watshop-apk:" + seed).encode()).digest()) if seed else random.SystemRandom()


def is_prime(n):
    if n < 2:
        return False
    for p in (2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37):
        if n % p == 0:
            return n == p
    d, s = n - 1, 0
    while d % 2 == 0:
        d //= 2
        s += 1
    for _ in range(40):
        a = rng.randrange(2, n - 2)
        x = pow(a, d, n)
        if x in (1, n - 1):
            continue
        for _ in range(s - 1):
            x = pow(x, 2, n)
            if x == n - 1:
                break
        else:
            return False
    return True


def prime(bits):
    while True:
        c = rng.getrandbits(bits) | (1 << (bits - 1)) | (1 << (bits - 2)) | 1
        if is_prime(c) and (c - 1) % 65537:
            return c


e = 65537
while True:
    p, q = prime(1024), prime(1024)
    if p != q:
        break
if p < q:
    p, q = q, p
n = p * q
phi = (p - 1) * (q - 1)
d = pow(e, -1, phi)
priv = rsa.RSAPrivateNumbers(p, q, d, d % (p - 1), d % (q - 1), pow(q, -1, p),
                             rsa.RSAPublicNumbers(e, n)).private_key()

# fixed name, serial and dates: same seed -> byte-identical certificate
name = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, "WATshop Gauge"),
                  x509.NameAttribute(NameOID.ORGANIZATION_NAME, "WATshop"),
                  x509.NameAttribute(NameOID.COUNTRY_NAME, "TH")])
cert = (x509.CertificateBuilder().subject_name(name).issuer_name(name)
        .public_key(priv.public_key()).serial_number(20261204)
        .not_valid_before(datetime.datetime(2026, 1, 1))
        .not_valid_after(datetime.datetime(2076, 1, 1))
        .sign(priv, hashes.SHA256()))

pw = os.environ.get("APK_STORE_PASS", "android").encode()
open(out, "wb").write(pkcs12.serialize_key_and_certificates(
    b"watshop", priv, cert, None, serialization.BestAvailableEncryption(pw)))
fp = hashlib.sha256(cert.public_bytes(serialization.Encoding.DER)).hexdigest()[:16]
print("signing key ready (%s), certificate %s" % ("from APK_SIGN_SEED" if seed else "random, no secret set", fp))
