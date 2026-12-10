from contextlib import asynccontextmanager
from functools import partial

import httpx
from anyio import to_thread


@asynccontextmanager
async def provider_client(timeout: float | httpx.Timeout):
    # HTTPX loads TLS certificates and proxy configuration during construction.
    client = await to_thread.run_sync(partial(httpx.AsyncClient, timeout=timeout))
    async with client:
        yield client
