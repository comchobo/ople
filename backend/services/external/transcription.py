import base64
import json

import httpx
from anyio import to_thread

from services.external.exceptions import ProviderError
from services.external.http import provider_client
from utils.env import required


def _whisper_payload(audio: bytes) -> bytes:
    return json.dumps(
        {"audio": base64.b64encode(audio).decode(), "language": "ko", "task": "transcribe"}
    ).encode()


async def transcribe(audio: bytes, content_type: str) -> str:
    model = required("CLOUDFLARE_STT_MODEL")
    url = (
        "https://api.cloudflare.com/client/v4/accounts/"
        f"{required('CLOUDFLARE_ACCOUNT_ID')}/ai/run/{model}"
    )
    headers = {"Authorization": f"Bearer {required('CLOUDFLARE_API_TOKEN')}"}
    try:
        async with provider_client(timeout=120) as client:
            if "whisper-large-v3-turbo" in model:
                response = await client.post(
                    url,
                    headers={**headers, "Content-Type": "application/json"},
                    content=await to_thread.run_sync(_whisper_payload, audio),
                )
            else:
                response = await client.post(
                    url, headers={**headers, "Content-Type": content_type}, content=audio
                )
        response.raise_for_status()
        data = response.json()
        text = data.get("result", {}).get("text", "").strip()
        if not data.get("success") or not text:
            raise ProviderError("음성을 인식하지 못했습니다. 다시 녹음해주세요.")
        return text
    except (httpx.HTTPError, ValueError) as exc:
        raise ProviderError("음성 인식 서비스에 연결할 수 없습니다. 다시 시도해주세요.") from exc
