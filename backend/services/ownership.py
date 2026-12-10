from fastapi import HTTPException
from sqlmodel.ext.asyncio.session import AsyncSession


async def owned(db: AsyncSession, model, item_id: str, user_id: str):
    item = await db.get(model, item_id)
    if item is None or item.user_id != user_id:
        raise HTTPException(404, "항목을 찾을 수 없습니다.")
    return item
