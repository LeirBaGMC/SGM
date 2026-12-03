"""Valida el Access Token de Cognito y los roles. El ID del usuario sale SIEMPRE del token."""

from __future__ import annotations

import hmac
import os
from collections.abc import Iterable
from dataclasses import dataclass, field
from typing import Protocol

import jwt
from fastapi import Depends, Header, HTTPException, Request, status

ROLES = ("admin", "coordinador", "tutor", "postulante")


@dataclass(frozen=True)
class AuthUser:
    sub: str
    username: str
    roles: tuple[str, ...]
    access_token: str = field(repr=False)


def roles_from_groups(groups: object) -> tuple[str, ...]:
    """Grupos de Cognito → roles. Sin grupo = postulante (MASTER_PLAN §7)."""
    items = groups if isinstance(groups, list) else []
    roles = tuple(g for g in items if isinstance(g, str) and g in ROLES)
    return roles or ("postulante",)


class AccessTokenVerifier(Protocol):
    def verify(self, token: str) -> AuthUser: ...


def _user_from_claims(claims: dict, token: str, client_ids: Iterable[str]) -> AuthUser:
    if claims.get("token_use") != "access":
        raise jwt.InvalidTokenError("token_use debe ser access")
    if claims.get("client_id") not in set(client_ids):
        raise jwt.InvalidTokenError("client_id no autorizado")
    return AuthUser(
        sub=str(claims["sub"]),
        username=str(claims.get("username", claims["sub"])),
        roles=roles_from_groups(claims.get("cognito:groups")),
        access_token=token,
    )


class CognitoVerifier:
    """Verificador real: firma con JWKS, iss, exp, token_use=access y client_id."""

    def __init__(self, user_pool_id: str, client_ids: list[str], region: str = "us-east-1") -> None:
        if not user_pool_id or not client_ids:
            raise ValueError("Falta COGNITO_USER_POOL_ID o COGNITO_CLIENT_IDS")
        self.issuer = f"https://cognito-idp.{region}.amazonaws.com/{user_pool_id}"
        self.client_ids = client_ids
        self._jwks = jwt.PyJWKClient(f"{self.issuer}/.well-known/jwks.json", cache_keys=True)

    def verify(self, token: str) -> AuthUser:
        key = self._jwks.get_signing_key_from_jwt(token).key
        claims = jwt.decode(
            token, key, algorithms=["RS256"], issuer=self.issuer, options={"require": ["exp", "iss", "sub"]}
        )
        return _user_from_claims(claims, token, self.client_ids)


_verifier: AccessTokenVerifier | None = None


def get_verifier() -> AccessTokenVerifier:
    """Dependencia de FastAPI. Las pruebas la reemplazan con app.dependency_overrides."""
    global _verifier
    if _verifier is None:
        pool = os.environ.get("COGNITO_USER_POOL_ID", "")
        clients = [c.strip() for c in os.environ.get("COGNITO_CLIENT_IDS", "").split(",") if c.strip()]
        _verifier = CognitoVerifier(pool, clients, os.environ.get("AWS_REGION", "us-east-1"))
    return _verifier


def current_user(
    request: Request,
    authorization: str | None = Header(default=None),
    verifier: AccessTokenVerifier = Depends(get_verifier),
) -> AuthUser:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Falta el Access Token")
    try:
        user = verifier.verify(authorization[7:])
    except Exception as exc:  # cualquier fallo de validación es 401
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Access Token inválido o vencido") from exc
    request.state.user = user
    return user


def require_roles(*roles: str):
    """Uso: user: AuthUser = Depends(require_roles('coordinador', 'admin'))."""

    def dependency(user: AuthUser = Depends(current_user)) -> AuthUser:
        if not any(r in user.roles for r in roles):
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Tu rol no permite esta acción")
        return user

    return dependency


def internal_token(x_internal_token: str | None = Header(default=None)) -> None:
    """Para rutas /internal/v1/...: exige la cabecera X-Internal-Token."""
    expected = os.environ.get("INTERNAL_TOKEN", "")
    if not expected or not x_internal_token or not hmac.compare_digest(x_internal_token, expected):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Token interno inválido")
