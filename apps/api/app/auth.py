from __future__ import annotations

import hashlib
import hmac
import os
import re
import secrets
import time
from typing import Any
from urllib.parse import urlencode

import httpx
import jwt
from fastapi import Depends, Header, HTTPException
from sqlalchemy.orm import Session

from .database import get_db
from .models import User

JWT_SECRET = os.getenv("JWT_SECRET", "dev-local-secret-change-in-prod-please")
JWT_ALGORITHM = "HS256"
JWT_EXPIRE_SECONDS = int(os.getenv("JWT_EXPIRE_SECONDS", str(7 * 24 * 3600)))
STEAM_OPENID_ENDPOINT = "https://steamcommunity.com/openid/login"


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    dk = hashlib.scrypt(password.encode("utf-8"), salt=salt, n=2**14, r=8, p=1, dklen=32)
    return f"scrypt${salt.hex()}${dk.hex()}"


def verify_password(password: str, stored: str | None) -> bool:
    if not stored or not stored.startswith("scrypt$"):
        return False
    parts = stored.split("$")
    if len(parts) != 3:
        return False
    salt = bytes.fromhex(parts[1])
    expected = bytes.fromhex(parts[2])
    actual = hashlib.scrypt(password.encode("utf-8"), salt=salt, n=2**14, r=8, p=1, dklen=32)
    return hmac.compare_digest(actual, expected)


def create_access_token(user: User) -> str:
    now = int(time.time())
    payload = {
        "sub": str(user.id),
        "username": user.username,
        "steam_id": user.steam_id,
        "role": user.role,
        "iat": now,
        "exp": now + JWT_EXPIRE_SECONDS,
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)


def serialize_user(user: User) -> dict[str, Any]:
    return {
        "id": user.id,
        "email": user.email,
        "username": user.username,
        "steam_id": user.steam_id,
        "avatar_url": user.avatar_url,
        "role": user.role,
        "created_at": user.created_at,
    }


def get_optional_user(
    authorization: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> User | None:
    if not authorization or not authorization.lower().startswith("bearer "):
        return None
    token = authorization.split(" ", 1)[1].strip()
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        uid = int(payload["sub"])
    except Exception:
        return None
    return db.get(User, uid)


def require_user(user: User | None = Depends(get_optional_user)) -> User:
    if user is None:
        raise HTTPException(status_code=401, detail="请先注册或登录账号")
    return user


def build_steam_openid_redirect_url(callback_url: str, realm: str) -> str:
    params = {
        "openid.ns": "http://specs.openid.net/auth/2.0",
        "openid.mode": "checkid_setup",
        "openid.return_to": callback_url,
        "openid.realm": realm,
        "openid.identity": "http://specs.openid.net/auth/2.0/identifier_select",
        "openid.claimed_id": "http://specs.openid.net/auth/2.0/identifier_select",
    }
    return f"{STEAM_OPENID_ENDPOINT}?{urlencode(params)}"


async def verify_steam_openid_callback(query_params: dict[str, str]) -> str:
    """向 Steam OpenID 2.0 服务端发起 check_authentication 验签，返回认证后的 SteamID64。"""
    if query_params.get("openid.mode") != "id_res":
        raise HTTPException(status_code=400, detail="Steam OpenID 回调状态无效")

    verify_payload = dict(query_params)
    verify_payload["openid.mode"] = "check_authentication"

    async with httpx.AsyncClient(timeout=12.0) as client:
        resp = await client.post(STEAM_OPENID_ENDPOINT, data=verify_payload)
    if "is_valid:true" not in resp.text:
        raise HTTPException(status_code=401, detail="Steam OpenID 签名校验失败")

    claimed = query_params.get("openid.claimed_id", "")
    m = re.search(r"/openid/id/(\d{17})$", claimed)
    if not m:
        raise HTTPException(status_code=400, detail="无法从 Steam OpenID 回调中提取 SteamID64")
    return m.group(1)
