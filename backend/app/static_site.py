"""Serve the built React app from the same server as the API, for a one-container setup."""

import os
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse

_BACKEND_DIR = Path(__file__).resolve().parent.parent

# Paths the frontend must never answer: a missing API route or upload stays a real 404.
_RESERVED = ("api", "uploads")


def frontend_dist() -> Path:
    """FRONTEND_DIST, or ../frontend/dist; a relative path is taken from the backend folder."""
    folder = Path(os.environ.get("FRONTEND_DIST", "../frontend/dist"))
    if not folder.is_absolute():
        folder = _BACKEND_DIR / folder
    return folder.resolve()


def mount_frontend(app: FastAPI) -> None:
    """Serve the built files and send index.html for page routes. Does nothing without a build."""
    dist = frontend_dist()
    index = dist / "index.html"
    if not index.is_file():
        return

    @app.api_route("/{path:path}", methods=["GET", "HEAD"], include_in_schema=False)
    def frontend(path: str):
        if path.split("/", 1)[0] in _RESERVED:
            raise HTTPException(404, "Not Found")
        if path:
            try:
                file = (dist / path).resolve()
                if file.is_relative_to(dist) and file.is_file():
                    return FileResponse(file)
            except (ValueError, OSError):  # a NUL byte or an impossible name in the address (BE3-10)
                pass
        return FileResponse(index)

    @app.api_route("/{path:path}", methods=["POST", "PUT", "PATCH", "DELETE"], include_in_schema=False)
    def no_such_route(path: str):
        raise HTTPException(404, "Not Found")  # not 405: there is simply no such route (BE3-18)
