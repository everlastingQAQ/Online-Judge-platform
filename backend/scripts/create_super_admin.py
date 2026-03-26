#!/usr/bin/env python
"""Create or update a super-admin user for local development."""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[1]
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from sqlalchemy import select

from app.core.roles import ROLE_ADMIN
from app.core.security import get_password_hash
from app.db.session import SessionLocal
from app.models.user import User


def parse_args() -> argparse.Namespace:
    """Parse CLI arguments for super-admin account creation."""
    parser = argparse.ArgumentParser(description="Create or update a local super-admin user.")
    parser.add_argument("--username", default="superadmin", help="Super-admin username")
    parser.add_argument("--email", default="superadmin@example.com", help="Super-admin email")
    parser.add_argument("--password", default="superadmin123456", help="Super-admin password")
    return parser.parse_args()


def main() -> None:
    """Create a super-admin user if it does not exist, or update it if it does."""
    args = parse_args()
    db = SessionLocal()
    try:
        user = db.scalar(select(User).where(User.username == args.username))
        if user is None:
            user = User(
                username=args.username,
                email=args.email,
                password_hash=get_password_hash(args.password),
                role=ROLE_ADMIN,
                is_super_admin=True,
                is_active=True,
            )
            db.add(user)
            db.commit()
            print(f"Created super admin user: {args.username}")
            return

        user.email = args.email
        user.password_hash = get_password_hash(args.password)
        user.role = ROLE_ADMIN
        user.is_super_admin = True
        user.is_active = True
        db.commit()
        print(f"Updated super admin user: {args.username}")
    finally:
        db.close()


if __name__ == "__main__":
    main()
