from os import environ

from sqlmodel import create_engine

engine = create_engine(
    environ["DATABASE_URL"].replace("postgresql://", "postgresql+psycopg://"),
    pool_pre_ping=True,
)
