from contextlib import closing

from anyio import CapacityLimiter, to_thread
from boto3 import Session
from botocore.config import Config
from botocore.exceptions import BotoCoreError, ClientError

from services.external.exceptions import ProviderError
from utils.env import required

_speech_slots = CapacityLimiter(8)


async def speak_question(text: str) -> bytes:
    return await to_thread.run_sync(_speak_question, text, limiter=_speech_slots)


def _speak_question(text: str) -> bytes:
    try:
        client = Session().client(
            "polly",
            region_name=required("AWS_REGION"),
            config=Config(connect_timeout=3, read_timeout=15, retries={"total_max_attempts": 2}),
        )
        with closing(client):
            response = client.synthesize_speech(
                Text=text,
                TextType="text",
                VoiceId="Seoyeon",
                LanguageCode="ko-KR",
                Engine="standard",
                OutputFormat="mp3",
            )
            with closing(response["AudioStream"]) as audio:
                return audio.read()
    except (BotoCoreError, ClientError) as exc:
        raise ProviderError("질문 음성을 준비하지 못했어요. 다시 시도해주세요.") from exc
