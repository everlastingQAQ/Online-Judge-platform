from __future__ import annotations

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.api.deps import get_current_admin_user, get_current_user, get_db, get_optional_current_user
from app.db.base import Base
from app.models import User
from app.main import app


@pytest.fixture
def db_session() -> Session:
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(engine)
    TestingSessionLocal = sessionmaker(bind=engine, autocommit=False, autoflush=False)
    session = TestingSessionLocal()
    try:
        yield session
    finally:
        session.close()
        Base.metadata.drop_all(engine)
        engine.dispose()


@pytest.fixture
def sample_user(db_session: Session) -> User:
    user = User(
        id=1,
        username="alice",
        email="alice@example.com",
        avatar_key="Notch",
        password_hash="hash",
        role="user",
        is_super_admin=False,
        is_active=True,
    )
    db_session.add(user)
    db_session.commit()
    return user


@pytest.fixture
def admin_user(db_session: Session) -> User:
    user = User(
        id=2,
        username="admin",
        email="admin@example.com",
        avatar_key="Dream",
        password_hash="hash",
        role="admin",
        is_super_admin=False,
        is_active=True,
    )
    db_session.add(user)
    db_session.commit()
    return user


@pytest.fixture
def super_admin_user(db_session: Session) -> User:
    user = User(
        id=3,
        username="superadmin",
        email="superadmin@example.com",
        avatar_key="Steve",
        password_hash="hash",
        role="admin",
        is_super_admin=True,
        is_active=True,
    )
    db_session.add(user)
    db_session.commit()
    return user


@pytest.fixture
def api_client(db_session: Session):
    def override_get_db():
        try:
            yield db_session
        finally:
            pass

    app.dependency_overrides[get_db] = override_get_db
    client = TestClient(app)
    try:
        yield client
    finally:
        app.dependency_overrides.clear()


@pytest.fixture
def use_user(sample_user: User):
    def _apply(user: User | None = sample_user):
        app.dependency_overrides[get_current_user] = (lambda: user)
        app.dependency_overrides[get_optional_current_user] = (lambda: user)
        app.dependency_overrides[get_current_admin_user] = (lambda: user)

    return _apply
