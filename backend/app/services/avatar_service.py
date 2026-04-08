"""Avatar helpers."""

from __future__ import annotations

from io import BytesIO
import re
import random
from pathlib import Path
from secrets import token_hex
from time import time
from urllib.parse import quote

from PIL import Image, ImageOps
import requests

AVATAR_NAME_PATTERN = re.compile(r"^[A-Za-z0-9_]{1,16}$")
DEFAULT_MINECRAFT_AVATAR_NAME = "Steve"
AVATAR_UPLOAD_MAX_BYTES = 512 * 1024
AVATAR_RENDER_SIZE = 256
RANDOM_AVATAR_NAMES = [
    "Notch",
    "jeb_",
    "Dinnerbone",
    "Dream",
    "Technoblade",
    "Etho",
    "MumboJumbo",
    "Grian",
    "Ph1LzA",
    "CaptainSparklez",
]
LEGACY_AVATAR_KEYS = {
    "aurora",
    "ocean",
    "rose",
    "creeper",
    "enderman",
    "slime",
    "blaze",
    "villager",
    "piglin",
    "snow_golem",
    "prismarine",
    "random",
}
UPLOAD_SUBDIR = "avatars"
UPLOAD_PREFIX = "/avatars/"
MINECRAFT_CACHE_SUBDIR = "minecraft"
MINECRAFT_PFP_URL_TEMPLATE = "https://www.minecraftpfp.com/api/pfp/{avatar_name}.png"
CONTENT_TYPE_TO_EXT = {
    "image/png": ".png",
    "image/jpeg": ".jpg",
    "image/webp": ".webp",
    "image/gif": ".gif",
}
EXT_TO_CONTENT_TYPE = {
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".gif": "image/gif",
}


def _build_default_avatar_svg(seed: str) -> str:
    """Generate a simple local SVG avatar."""
    label = (seed[:2] or "OJ").upper()
    hue = sum(ord(char) for char in seed) % 360
    accent = (hue + 28) % 360
    return f"""<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="hsl({hue} 78% 48%)"/>
      <stop offset="100%" stop-color="hsl({accent} 74% 34%)"/>
    </linearGradient>
  </defs>
  <rect width="256" height="256" rx="64" fill="url(#bg)"/>
  <circle cx="196" cy="60" r="22" fill="rgba(255,255,255,0.7)"/>
  <rect x="66" y="74" width="124" height="124" rx="36" fill="none" stroke="rgba(255,255,255,0.22)" stroke-width="5"/>
  <text x="128" y="146" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="72" font-weight="700" fill="white">{label}</text>
</svg>"""


def get_default_avatar_keys() -> list[str]:
    """Return example names supported by the random generator."""
    return list(RANDOM_AVATAR_NAMES)


def sanitize_avatar_name(value: str | None) -> str:
    """Return a valid Minecraft username or an empty string."""
    candidate = (value or "").strip()
    return candidate if AVATAR_NAME_PATTERN.fullmatch(candidate) else ""


def is_valid_avatar_key(value: str) -> bool:
    """Check whether the provided avatar value is supported."""
    return value == "random" or bool(sanitize_avatar_name(value))


def pick_default_avatar_key(seed: str) -> str:
    """Use the username-like seed itself as the default avatar when possible."""
    username = seed.split(":", 1)[0]
    return sanitize_avatar_name(username) or DEFAULT_MINECRAFT_AVATAR_NAME


def pick_random_avatar_key() -> str:
    """Pick a random Minecraft username for avatar generation."""
    return random.choice(RANDOM_AVATAR_NAMES)


def resolve_avatar_name(value: str | None, username: str) -> str:
    """Map legacy avatar keys to a real Minecraft username."""
    normalized_username = sanitize_avatar_name(username)
    if not normalized_username:
        return DEFAULT_MINECRAFT_AVATAR_NAME

    candidate = sanitize_avatar_name(value)
    if candidate:
        return candidate
    if value in LEGACY_AVATAR_KEYS:
        return normalized_username
    return normalized_username


def is_uploaded_avatar_path(value: str | None) -> bool:
    """Check whether the avatar value points to an uploaded local image."""
    return bool(value and value.startswith("/public/upload/avatars/"))


def build_uploaded_avatar_path(*, public_upload_dir: str, public_upload_url_prefix: str, user_id: int, content_type: str) -> tuple[Path, str]:
    """Build filesystem and public URL paths for an uploaded avatar."""
    extension = CONTENT_TYPE_TO_EXT[content_type]
    avatar_dir = Path(public_upload_dir) / UPLOAD_SUBDIR
    avatar_dir.mkdir(parents=True, exist_ok=True)
    filename = f"user-{user_id}-{int(time())}-{token_hex(4)}{extension}"
    file_path = avatar_dir / filename
    public_path = f"{public_upload_url_prefix.rstrip('/')}{UPLOAD_PREFIX}{filename}"
    return file_path, public_path


def normalize_uploaded_avatar(body: bytes) -> tuple[bytes, str]:
    """Crop uploaded avatars to the default square ratio and compress them."""
    with Image.open(BytesIO(body)) as image:
        normalized = ImageOps.exif_transpose(image).convert("RGBA")
        fitted = ImageOps.fit(
            normalized,
            (AVATAR_RENDER_SIZE, AVATAR_RENDER_SIZE),
            method=Image.Resampling.LANCZOS,
            centering=(0.5, 0.5),
        )

    for quality in (90, 84, 78, 72, 66):
        output = BytesIO()
        fitted.save(output, format="WEBP", quality=quality, method=6)
        rendered = output.getvalue()
        if len(rendered) <= AVATAR_UPLOAD_MAX_BYTES:
            return rendered, "image/webp"

    raise ValueError("Avatar image must be 512KB or smaller after processing")


def normalize_avatar_content_type(content_type: str | None, filename: str | None = None) -> str:
    """Normalize browser-reported content types and infer from filename when missing."""
    candidate = (content_type or "").split(";", 1)[0].strip().lower()
    if candidate in CONTENT_TYPE_TO_EXT:
        return candidate
    suffix = Path(filename or "").suffix.lower()
    return EXT_TO_CONTENT_TYPE.get(suffix, "")


def build_default_avatar_path(*, public_upload_dir: str, public_upload_url_prefix: str, user_id: int, seed: str) -> tuple[Path, str]:
    """Build filesystem and public URL paths for a generated default avatar."""
    avatar_dir = Path(public_upload_dir) / UPLOAD_SUBDIR
    avatar_dir.mkdir(parents=True, exist_ok=True)
    safe_seed = re.sub(r"[^A-Za-z0-9_-]", "", seed)[:24] or "default"
    filename = f"default-user-{user_id}-{safe_seed}.svg"
    file_path = avatar_dir / filename
    public_path = f"{public_upload_url_prefix.rstrip('/')}{UPLOAD_PREFIX}{quote(filename)}"
    return file_path, public_path


def write_default_avatar_file(*, public_upload_dir: str, public_upload_url_prefix: str, user_id: int, seed: str) -> str:
    """Write a generated default avatar locally and return its public path."""
    file_path, public_path = build_default_avatar_path(
        public_upload_dir=public_upload_dir,
        public_upload_url_prefix=public_upload_url_prefix,
        user_id=user_id,
        seed=seed,
    )
    file_path.write_text(_build_default_avatar_svg(seed), encoding="utf-8")
    return public_path


def build_cached_minecraft_avatar_path(*, public_upload_dir: str, public_upload_url_prefix: str, avatar_name: str) -> tuple[Path, str]:
    """Build filesystem and public URL paths for one cached minecraft avatar image."""
    avatar_dir = Path(public_upload_dir) / UPLOAD_SUBDIR / MINECRAFT_CACHE_SUBDIR
    avatar_dir.mkdir(parents=True, exist_ok=True)
    filename = f"{avatar_name}.png"
    file_path = avatar_dir / filename
    public_path = f"{public_upload_url_prefix.rstrip('/')}{UPLOAD_PREFIX}{MINECRAFT_CACHE_SUBDIR}/{quote(filename)}"
    return file_path, public_path


def fetch_and_cache_minecraft_avatar(*, public_upload_dir: str, public_upload_url_prefix: str, avatar_name: str) -> tuple[Path, str]:
    """Fetch one minecraftpfp avatar into local storage when it is not cached yet."""
    normalized_name = sanitize_avatar_name(avatar_name)
    if not normalized_name:
        raise ValueError("Avatar name must be 1-16 letters, digits, or underscores")

    file_path, public_path = build_cached_minecraft_avatar_path(
        public_upload_dir=public_upload_dir,
        public_upload_url_prefix=public_upload_url_prefix,
        avatar_name=normalized_name,
    )
    if file_path.exists():
        return file_path, public_path

    response = requests.get(
        MINECRAFT_PFP_URL_TEMPLATE.format(avatar_name=quote(normalized_name)),
        timeout=15,
    )
    response.raise_for_status()
    file_path.write_bytes(response.content)
    return file_path, public_path


def remove_uploaded_avatar_file(public_upload_dir: str, avatar_value: str | None) -> None:
    """Delete a previously uploaded avatar if it belongs to the local upload directory."""
    if not is_uploaded_avatar_path(avatar_value):
        return
    filename = Path(avatar_value).name
    file_path = Path(public_upload_dir) / UPLOAD_SUBDIR / filename
    if file_path.exists():
        file_path.unlink()
