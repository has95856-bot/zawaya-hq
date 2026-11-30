"""Minimal Web Push sender (RFC 8291 aes128gcm + RFC 8292 VAPID), stdlib + `cryptography` only.

No secrets live in this file. The VAPID private key is passed in by the caller
(GitHub Actions secret or Sanad's private secrets file).
"""
import base64
import json
import os
import struct
import time
import urllib.error
import urllib.parse
import urllib.request

from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.asymmetric.utils import decode_dss_signature
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.hkdf import HKDF


def b64u(b: bytes) -> str:
    return base64.urlsafe_b64encode(b).rstrip(b'=').decode()


def ub64(s: str) -> bytes:
    return base64.urlsafe_b64decode(s + '=' * (-len(s) % 4))


def _hkdf(salt: bytes, ikm: bytes, info: bytes, n: int) -> bytes:
    return HKDF(algorithm=hashes.SHA256(), length=n, salt=salt, info=info).derive(ikm)


def private_key_from_b64(raw32_b64: str):
    d = int.from_bytes(ub64(raw32_b64), 'big')
    return ec.derive_private_key(d, ec.SECP256R1())


def public_key_b64(priv) -> str:
    pub = priv.public_key().public_bytes(serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint)
    return b64u(pub)


def generate_vapid():
    priv = ec.generate_private_key(ec.SECP256R1())
    d = priv.private_numbers().private_value.to_bytes(32, 'big')
    return b64u(d), public_key_b64(priv)


def encrypt(payload: bytes, p256dh_b64: str, auth_b64: str) -> bytes:
    ua_pub = ub64(p256dh_b64)
    auth = ub64(auth_b64)
    ua_key = ec.EllipticCurvePublicKey.from_encoded_point(ec.SECP256R1(), ua_pub)
    as_priv = ec.generate_private_key(ec.SECP256R1())
    as_pub = as_priv.public_key().public_bytes(serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint)
    shared = as_priv.exchange(ec.ECDH(), ua_key)
    ikm = _hkdf(auth, shared, b'WebPush: info\x00' + ua_pub + as_pub, 32)
    salt = os.urandom(16)
    cek = _hkdf(salt, ikm, b'Content-Encoding: aes128gcm\x00', 16)
    nonce = _hkdf(salt, ikm, b'Content-Encoding: nonce\x00', 12)
    rs = 4096
    ct = AESGCM(cek).encrypt(nonce, payload + b'\x02', None)
    return salt + struct.pack('!IB', rs, len(as_pub)) + as_pub + ct


def vapid_header(endpoint: str, priv, subject: str) -> str:
    u = urllib.parse.urlsplit(endpoint)
    aud = f'{u.scheme}://{u.netloc}'
    head = b64u(json.dumps({'typ': 'JWT', 'alg': 'ES256'}, separators=(',', ':')).encode())
    body = b64u(json.dumps({'aud': aud, 'exp': int(time.time()) + 12 * 3600, 'sub': subject}, separators=(',', ':')).encode())
    signing = f'{head}.{body}'.encode()
    der = priv.sign(signing, ec.ECDSA(hashes.SHA256()))
    r, s = decode_dss_signature(der)
    sig = b64u(r.to_bytes(32, 'big') + s.to_bytes(32, 'big'))
    return f'vapid t={head}.{body}.{sig}, k={public_key_b64(priv)}'


def send(sub: dict, data: dict, priv, subject='mailto:golden.angles.om@gmail.com', ttl=6 * 3600, urgency='normal', topic=None, timeout=20):
    """Returns HTTP status (201/200 ok; 404/410 = subscription gone)."""
    endpoint = sub['endpoint']
    body = encrypt(json.dumps(data, ensure_ascii=False).encode(), sub['keys']['p256dh'], sub['keys']['auth'])
    headers = {
        'Content-Encoding': 'aes128gcm',
        'Content-Type': 'application/octet-stream',
        'TTL': str(ttl),
        'Urgency': urgency,
        'Authorization': vapid_header(endpoint, priv, subject),
    }
    if topic:
        headers['Topic'] = ''.join(ch for ch in topic if ch.isalnum() or ch in '-_')[:32]
    req = urllib.request.Request(endpoint, data=body, headers=headers, method='POST')
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.status
    except urllib.error.HTTPError as e:
        return e.code
