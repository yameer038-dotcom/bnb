"""Re-save the photos that were uploaded before every upload was cleaned (PERF-06, PRIV-05).

New uploads are saved as WebP in two sizes without hidden data (app/photos.py). Older ones are still the phone's
original: big, and with GPS data inside. This converts them:

    python -m app.clean_photos --dry-run     (only says what it would do)
    python -m app.clean_photos

It is safe to run again: a photo that is already clean is skipped, an old file is removed only after the database
points to the new one, and a photo that cannot be read is left as it is.
"""
import secrets
import sys

from sqlalchemy import select
from sqlalchemy.orm import Session

from .db import SessionLocal, init_db
from .photos import clean_copies
from .storage import remove_files, thumb_name, uploads_dir


def clean_all(db: Session, dry_run: bool = False) -> dict:
    from fastapi import HTTPException

    from .features.services.models import ServiceListing
    from .models import Place

    folder = uploads_dir()
    done = {"converted": 0, "already_clean": 0, "unreadable": 0}
    for model in (Place, ServiceListing):
        for row in db.scalars(select(model)).all():
            names = list(row.photos or [])
            if not names:
                continue
            updated, old_files = [], []
            for name in names:
                if name.endswith(".webp") and (folder / thumb_name(name)).exists():
                    done["already_clean"] += 1
                    updated.append(name)
                    continue
                source = folder / name
                try:
                    full, small = clean_copies(source.read_bytes())
                except (OSError, HTTPException):  # missing file, or not an image any more
                    done["unreadable"] += 1
                    updated.append(name)
                    continue
                done["converted"] += 1
                if dry_run:
                    updated.append(name)
                    continue
                new = f"{secrets.token_hex(16)}.webp"
                (folder / new).write_bytes(full)
                (folder / thumb_name(new)).write_bytes(small)
                updated.append(new)
                old_files.append(name)
            if updated != names:
                row.photos = updated
                db.commit()
                remove_files(old_files)  # only now that the database points to the new files
    return done


def main(argv: list[str]) -> None:
    init_db()
    with SessionLocal() as db:
        done = clean_all(db, dry_run="--dry-run" in argv)
    prefix = "Would convert" if "--dry-run" in argv else "Converted"
    print(f"{prefix} {done['converted']} photos; {done['already_clean']} were already clean; {done['unreadable']} could not be read.")


if __name__ == "__main__":
    main(sys.argv[1:])
