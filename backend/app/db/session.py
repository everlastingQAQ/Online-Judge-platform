"""Database engine and session configuration."""

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.core.config import settings

# Use a standard synchronous SQLAlchemy engine for the initial backend version.
engine = create_engine(settings.database_url, pool_pre_ping=True)

# Disable autocommit/autoflush for more explicit transaction handling.
SessionLocal = sessionmaker(bind=engine, autocommit=False, autoflush=False)
