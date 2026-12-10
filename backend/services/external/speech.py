from contextlib import closing

import boto3
from botocore.config import Config
from botocore.exceptions import BotoCoreError, ClientError

from services.external.exceptions import ProviderError
from utils.env import required


def speak_question(text: str) -> bytes:
    try:
        client = boto3.client(
            "polly",
            region_name=required("AWS_REGION"),
            config=Config(connect_timeout=3, read_timeout=15, retries={"total_max_attempts": 2}),
        )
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
