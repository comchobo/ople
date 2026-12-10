from contextlib import closing

from anyio import CapacityLimiter, to_thread
from boto3 import Session

from utils.env import required

_email_slots = CapacityLimiter(8)


async def send_code(email: str, code: str):
    await send_message(email, "Ople 가입 인증번호", f"인증번호: {code}\n10분 동안 유효합니다.")


async def send_reset_link(email: str, link: str):
    await send_message(
        email,
        "Ople 비밀번호 재설정",
        f"아래 링크에서 새 비밀번호를 설정하세요. 링크는 30분 동안 유효합니다.\n{link}\n"
        "요청하지 않았다면 이 메일을 무시하세요.",
    )


async def send_message(email: str, subject: str, text: str):
    await to_thread.run_sync(_send_message, email, subject, text, limiter=_email_slots)


def _send_message(email: str, subject: str, text: str):
    with closing(Session().client("sesv2", region_name=required("AWS_REGION"))) as client:
        client.send_email(
            FromEmailAddress=required("SES_FROM_EMAIL"),
            Destination={"ToAddresses": [email]},
            Content={
                "Simple": {
                    "Subject": {"Data": subject, "Charset": "UTF-8"},
                    "Body": {"Text": {"Data": text, "Charset": "UTF-8"}},
                }
            },
        )
