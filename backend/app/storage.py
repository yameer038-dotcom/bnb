"""Where uploaded photos are kept on disk."""

import os
from pathlib import Path


def uploads_dir() -> Path:
    folder = Path(os.environ.get("UPLOADS_DIR") or Path(__file__).resolve().parent.parent / "uploads")
    folder.mkdir(parents=True, exist_ok=True)
    return folder


def thumb_name(name: str) -> str:
    """The small copy of a photo: abc.webp -> abc-sm.webp."""
    stem, dot, extension = name.rpartition(".")
    return f"{stem}-sm{dot}{extension}"


def remove_files(names: list[str]) -> None:
    for name in names:
        (uploads_dir() / name).unlink(missing_ok=True)
        (uploads_dir() / thumb_name(name)).unlink(missing_ok=True)
