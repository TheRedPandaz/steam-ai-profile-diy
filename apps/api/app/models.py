from __future__ import annotations

import time
from sqlalchemy import ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from .database import Base


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    email: Mapped[str | None] = mapped_column(String(255), unique=True, nullable=True, index=True)
    username: Mapped[str] = mapped_column(String(80), nullable=False)
    password_hash: Mapped[str | None] = mapped_column(String(255), nullable=True)
    steam_id: Mapped[str | None] = mapped_column(String(32), unique=True, nullable=True, index=True)
    avatar_url: Mapped[str] = mapped_column(String(512), default="")
    role: Mapped[str] = mapped_column(String(24), default="user")
    created_at: Mapped[int] = mapped_column(Integer, default=lambda: int(time.time()))


class CommunityThemeRecord(Base):
    __tablename__ = "community_themes"

    id: Mapped[str] = mapped_column(String(120), primary_key=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    author_name: Mapped[str] = mapped_column(String(120), default="Community Creator")
    author_user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True, index=True)
    description: Mapped[str] = mapped_column(Text, default="")
    tags_json: Mapped[str] = mapped_column(Text, default="[]")
    payload_json: Mapped[str] = mapped_column(Text, nullable=False)
    likes_count: Mapped[int] = mapped_column(Integer, default=0)
    status: Mapped[str] = mapped_column(String(24), default="published", index=True)
    created_at: Mapped[int] = mapped_column(Integer, default=lambda: int(time.time()))


class ThemeLike(Base):
    __tablename__ = "theme_likes"

    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), primary_key=True)
    theme_id: Mapped[str] = mapped_column(String(120), primary_key=True)
    created_at: Mapped[int] = mapped_column(Integer, default=lambda: int(time.time()))


class SyncJobRecord(Base):
    __tablename__ = "sync_jobs"

    job_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    token: Mapped[str] = mapped_column(String(128), nullable=False)
    export_id: Mapped[str] = mapped_column(String(64), nullable=False)
    steam_id: Mapped[str] = mapped_column(String(64), default="unknown")
    showcase_mode: Mapped[str] = mapped_column(String(32), default="featured")
    status: Mapped[str] = mapped_column(String(32), default="READY")
    files_json: Mapped[str] = mapped_column(Text, default="[]")
    summary_bbcode: Mapped[str] = mapped_column(Text, default="")
    before_snapshot_json: Mapped[str | None] = mapped_column(Text, nullable=True)
    uploaded_item_ids_json: Mapped[str] = mapped_column(Text, default="[]")
    message: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[int] = mapped_column(Integer, default=lambda: int(time.time()))
    updated_at: Mapped[int] = mapped_column(Integer, default=lambda: int(time.time()))
