from sqlalchemy.ext.asyncio import create_async_engine
from sqlmodel.ext.asyncio.session import AsyncSession

from utils.env import required

url = required("DATABASE_URL")
engine = create_async_engine(
    url.replace("postgresql://", "postgresql+psycopg://", 1), pool_pre_ping=True
)


async def session():
    async with AsyncSession(engine, expire_on_commit=False) as db:
        yield db
