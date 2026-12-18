import base64
import zlib
from urllib.parse import parse_qs, urlsplit
from fastapi.testclient import TestClient
from app import main, profile, pob_parser


def test_character_import(monkeypatch):
    client = TestClient(main.app, base_url="http://127.0.0.1:18765")
    monkeypatch.setattr(profile, "CLIENT", "demo")
    monkeypatch.setattr(profile, "CONTACT", "test@example.org")
    monkeypatch.setattr(profile, "sessions", {})
    monkeypatch.setattr(
        main.session_store, "create_session", lambda **kw: {"id": "test"}
    )
    character = dict(
        name="Example",
        level=42,
        league="Standard",
        **{"class": "Ranger"},
        equipment=[dict(inventoryId="Weapon", typeLine="Bow")],
        skills=[dict(typeLine="Shot")],
        passives={"hashes": [123]},
    )

    async def fake(url, token=None, data=None):
        if data:
            assert data["code_verifier"]
            return dict(access_token="fake", expires_in=3600)
        assert token == "fake"
        return (
            {"characters": [character]}
            if url == profile.API
            else {"character": character}
        )

    monkeypatch.setattr(profile, "call", fake)
    root = "/api/profile/"
    assert client.get(root + "characters").status_code == 401
    assert (
        client.post(
            root + "connect", headers={"Origin": "https://example.com"}
        ).status_code
        == 403
    )
    link = client.post(root + "connect").json()["url"]
    query = parse_qs(urlsplit(link).query)
    assert query["scope"] == ["account:characters"]
    assert client.get(root + "callback?state=wrong&code=test").status_code == 400
    params = {"state": query["state"][0], "code": "test"}
    assert (
        client.get(root + "callback", params=params, follow_redirects=False).status_code
        == 307
    )
    assert client.get(root + "callback", params=params).status_code == 400
    assert client.get(root + "characters").json()[0]["name"] == "Example"
    result = client.post(root + "import?name=Example").json()["variants"][0]
    assert result["items"][0]["slot"] == "mainHand"
    assert result["skills"][0]["name"] == "Shot"
    assert result["passives"]["selected_ids"] == ["123"]
    client.post(root + "disconnect")
    assert client.get(root + "characters").status_code == 401


def test_character_file(monkeypatch):
    monkeypatch.setattr(
        main.session_store, "create_session", lambda **kw: {"id": "test"}
    )
    monkeypatch.setattr(pob_parser, "cache_build_xml", lambda xml: None)
    xml = b'<PathOfBuilding2><Build level="41" className="Ranger"/></PathOfBuilding2>'
    code = base64.urlsafe_b64encode(zlib.compress(xml)).decode()
    result = TestClient(main.app).post("/api/pob/import", json={"code_or_url": code})
    assert result.json()["class_name"] == "Ranger"
