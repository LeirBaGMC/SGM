"""SOLO PARA PRUEBAS. Tokens firmados con una llave generada en memoria. La app real usa CognitoVerifier."""

from __future__ import annotations

import time

import jwt
from cryptography.hazmat.primitives.asymmetric import rsa

from .auth import AuthUser, _user_from_claims

ISSUER = "https://pruebas.sgm.local"
CLIENT_ID = "cliente-pruebas"


class TestAuth:
    __test__ = False  # evita que pytest la tome como clase de prueba

    def __init__(self) -> None:
        self._key = rsa.generate_private_key(public_exponent=65537, key_size=2048)

    def token(
        self,
        sub: str,
        roles: list[str] | None = None,
        expires_in: int = 600,
        token_use: str = "access",
        client_id: str = CLIENT_ID,
    ) -> str:
        now = int(time.time())
        claims = {
            "sub": sub,
            "username": sub,
            "iss": ISSUER,
            "iat": now,
            "exp": now + expires_in,
            "token_use": token_use,
            "client_id": client_id,
            "cognito:groups": roles or [],
        }
        return jwt.encode(claims, self._key, algorithm="RS256")

    def verify(self, token: str) -> AuthUser:
        claims = jwt.decode(token, self._key.public_key(), algorithms=["RS256"], issuer=ISSUER)
        return _user_from_claims(claims, token, [CLIENT_ID])
