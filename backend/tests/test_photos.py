import os
from pathlib import Path

from tests.helpers import account, live_place

JPEG = b"\xff\xd8\xff\xe0" + b"\x00" * 100
PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 100
WEBP = b"RIFF\x00\x00\x00\x00WEBPVP8 " + b"\x00" * 100
UPLOADS = Path(os.environ["UPLOADS_DIR"])


def upload(client, place_id, data, content_type="image/jpeg"):
    return client.post(f"/api/host/places/{place_id}/photos", content=data, headers={"Content-Type": content_type})


def test_upload_and_serve_photos(client):
    account(client, "host@example.com")
    place_id = live_place(client)
    for data in (JPEG, PNG, WEBP):
        assert upload(client, place_id, data).status_code == 201
    photos = client.get(f"/api/places/{place_id}").json()["photos"]
    assert len(photos) == 3 and [p.rsplit(".", 1)[1] for p in photos] == ["jpg", "png", "webp"]
    assert all(p.startswith("/uploads/") for p in photos)
    served = client.get(photos[1])
    assert served.status_code == 200 and served.content == PNG
    assert served.headers["content-type"] == "image/png"


def test_type_is_checked_by_content_not_by_header(client):
    account(client, "host@example.com")
    place_id = live_place(client)
    html = upload(client, place_id, b"<html><script>alert(1)</script></html>", "image/jpeg")
    assert (html.status_code, html.json()["detail"]) == (415, "bad_photo")
    assert upload(client, place_id, b"GIF89a" + b"\x00" * 50, "image/gif").status_code == 415
    assert upload(client, place_id, JPEG, "text/plain").status_code == 201


def test_size_and_count_limits(client):
    account(client, "host@example.com")
    place_id = live_place(client)
    big = upload(client, place_id, JPEG + b"\x00" * (5 * 1024 * 1024))
    assert (big.status_code, big.json()["detail"]) == (413, "photo_too_big")
    for _ in range(10):
        assert upload(client, place_id, JPEG).status_code == 201
    eleventh = upload(client, place_id, JPEG)
    assert (eleventh.status_code, eleventh.json()["detail"]) == (400, "too_many_photos")


def test_cover_and_remove(client):
    account(client, "host@example.com")
    place_id = live_place(client)
    upload(client, place_id, JPEG)
    upload(client, place_id, PNG)
    first, second = client.get(f"/api/host/places/{place_id}").json()["photos"]
    name = second.rsplit("/", 1)[1]

    photos = client.post(f"/api/host/places/{place_id}/photos/{name}/cover").json()["photos"]
    assert photos == [second, first]

    assert client.delete(f"/api/host/places/{place_id}/photos/{name}").json()["photos"] == [first]
    assert not (UPLOADS / name).exists()
    assert client.delete(f"/api/host/places/{place_id}/photos/{name}").status_code == 404


def test_only_the_owner_manages_photos(client):
    account(client, "host@example.com")
    place_id = live_place(client)
    upload(client, place_id, JPEG)
    name = client.get(f"/api/host/places/{place_id}").json()["photos"][0].rsplit("/", 1)[1]
    account(client, "other@example.com")
    assert upload(client, place_id, JPEG).status_code == 403
    assert client.delete(f"/api/host/places/{place_id}/photos/{name}").status_code == 403
    assert (UPLOADS / name).exists()


def test_deleting_a_place_deletes_its_photos(client):
    account(client, "host@example.com")
    body = {"type": "farm", "city": "hama", "name": {"en": "Draft"}}
    place_id = client.post("/api/host/places", json=body).json()["id"]
    upload(client, place_id, JPEG)
    name = client.get(f"/api/host/places/{place_id}").json()["photos"][0].rsplit("/", 1)[1]
    assert client.delete(f"/api/host/places/{place_id}").status_code == 204
    assert not (UPLOADS / name).exists()


def test_examples_have_no_photos(client):
    assert client.get("/api/places/courtyard-house").json()["photos"] == []
