import boto3

from utils.env import required


def send_code(email: str, code: str):
    send_message(email, "Ople 가입 인증번호", f"인증번호: {code}\n10분 동안 유효합니다.")


def send_reset_link(email: str, link: str):
    send_message(
        email,
        "Ople 비밀번호 재설정",
        f"아래 링크에서 새 비밀번호를 설정하세요. 링크는 30분 동안 유효합니다.\n{link}\n"
        "요청하지 않았다면 이 메일을 무시하세요.",
    )


def send_message(email: str, subject: str, text: str):
    client = boto3.client("sesv2", region_name=required("AWS_REGION"))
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
