"""Give an existing account the admin role.

    python -m app.make_admin someone@example.com
"""

import sys

from .db import SessionLocal, init_db
from .models import User


def main(email: str) -> None:
    init_db()
    with SessionLocal() as db:
        user = db.query(User).filter(User.email == email.strip().lower()).first()
        if user is None:
            sys.exit(f"No account with the email {email}.")
        user.role = "admin"
        db.commit()
        print(f"{user.email} is now an admin.")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit("usage: python -m app.make_admin EMAIL")
    main(sys.argv[1])
