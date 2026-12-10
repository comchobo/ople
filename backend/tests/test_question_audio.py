from io import BytesIO
from unittest.mock import Mock

from models.recordings import InterviewQuestion
from services.external import speech


def test_audio_only_synthesizes_the_users_stored_question(client, db, signed_in, monkeypatch):
    provider = Mock()
    stream = BytesIO(b"mp3")
    provider.synthesize_speech.return_value = {"AudioStream": stream}
    monkeypatch.setenv("AWS_REGION", "ap-northeast-2")
    monkeypatch.setattr(speech.boto3, "client", lambda *a, **kw: provider)
    url = "/api/interview/session/questions/0/audio"
    assert client.get(url).status_code == 404
    provider.synthesize_speech.assert_not_called()
    db.add(
        InterviewQuestion(
            user_id=signed_in.id, interview_id="session", question_index=0, text="질문"
        )
    )
    db.commit()
    response = client.get(url)
    assert response.content == b"mp3" and response.headers["content-type"] == "audio/mpeg"
    assert stream.closed and provider.synthesize_speech.call_args.kwargs["Text"] == "질문"
