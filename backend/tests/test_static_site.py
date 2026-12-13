from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.static_site import mount_frontend


def make_app(monkeypatch, folder):
    monkeypatch.setenv("FRONTEND_DIST", str(folder))
    app = FastAPI()

    @app.get("/api/health")
    def health():
        return {"status": "ok"}

    mount_frontend(app)
    return TestClient(app)


def test_serves_the_built_frontend(monkeypatch, tmp_path):
    (tmp_path / "assets").mkdir()
    (tmp_path / "index.html").write_text("<p>home page</p>")
    (tmp_path / "assets" / "app.js").write_text("console.log('hi')")
    (tmp_path.parent / "secret.txt").write_text("private")
    client = make_app(monkeypatch, tmp_path)

    assert client.get("/").text == "<p>home page</p>"
    assert client.get("/places/courtyard-house").text == "<p>home page</p>"
    assets = client.get("/assets/app.js")
    assert assets.text == "console.log('hi')"
    assert "javascript" in assets.headers["content-type"]
    assert client.get("/api/health").json() == {"status": "ok"}
    assert client.get("/api/missing").status_code == 404
    assert client.get("/uploads/photo.jpg").status_code == 404
    assert "private" not in client.get("/..%2Fsecret.txt").text


def test_does_nothing_without_a_build(monkeypatch, tmp_path):
    client = make_app(monkeypatch, tmp_path / "missing")

    assert client.get("/").status_code == 404
    assert client.get("/api/health").status_code == 200
