from anyio import CapacityLimiter, to_thread
from argon2 import PasswordHasher
from argon2.exceptions import VerificationError

_hasher = PasswordHasher()
# Argon2 uses significant memory and CPU per call; don't share the I/O thread budget.
_hash_slots = CapacityLimiter(4)


async def hash_password(password: str) -> str:
    return await to_thread.run_sync(_hasher.hash, password, limiter=_hash_slots)


async def check_password(encoded: str | None, password: str) -> bool:
    try:
        return encoded is not None and await to_thread.run_sync(
            _hasher.verify, encoded, password, limiter=_hash_slots
        )
    except VerificationError:
        return False
