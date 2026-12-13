"""Features that plug in by themselves.

Each module in this package can define database models (on `app.db.Base`) and a
FastAPI `router`. Every module is imported before the tables are created, and
every `router` is added to the app, so a new feature never edits main.py.
See docs/FEATURES.md.
"""

import importlib
import pkgutil

from fastapi import FastAPI


def modules():
    for info in sorted(pkgutil.iter_modules(__path__), key=lambda m: m.name):
        if not info.name.startswith("_"):
            yield importlib.import_module(f"{__name__}.{info.name}")


def import_all() -> None:
    """Import every feature, so its models are known before tables are created."""
    for _ in modules():
        pass


def load_features(app: FastAPI) -> None:
    for module in modules():
        router = getattr(module, "router", None)
        if router is not None:
            app.include_router(router)
