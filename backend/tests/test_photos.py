import os
from pathlib import Path

from io import BytesIO

from PIL import ExifTags, Image

from tests.helpers import account, live_place


def make(fmt, size=(64, 48), **save):
    out = BytesIO()
    Image.new("RGB", size, "green").save(out, fmt, **save)
    return out.getvalue()


JPEG, PNG, WEBP = make("JPEG"), make("PNG"), make("WEBP")
UPLOADS = Path(os.environ["UPLOADS_DIR"])


def upload(client, place_id, data, content_type="image/jpeg"):
    return client.post(f"/api/host/places/{place_id}/photos", content=data, headers={"Content-Type": content_type})


def test_upload_and_serve_photos(client):
    account(client, "host@example.com")
    place_id = live_place(client)
    for data in (JPEG, PNG, WEBP):
        assert upload(client, place_id, data).status_code == 201
    photos = client.get(f"/api/places/{place_id}").json()["photos"]
    assert len(photos) == 3 and all(p.endswith(".webp") for p in photos)  # every upload is saved again as WebP
    assert all(p.startswith("/uploads/") for p in photos)
    served = client.get(photos[1])
    assert served.status_code == 200 and served.headers["content-type"] == "image/webp"
    assert Image.open(BytesIO(served.content)).format == "WEBP"
    assert "immutable" in served.headers["cache-control"]
    small = client.get(photos[1].replace(".webp", "-sm.webp"))  # the list-size copy
    assert small.status_code == 200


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


def test_hidden_location_data_is_removed_and_big_photos_are_made_smaller():  # PRIV-05, PERF-06
    exif = Image.Exif()
    gps = exif.get_ifd(ExifTags.IFD.GPSInfo)
    gps[ExifTags.GPS.GPSLatitudeRef] = "N"
    gps[ExifTags.GPS.GPSLatitude] = (33.0, 30.0, 0.0)
    exif[ExifTags.Base.Make] = "SomePhone"
    original = make("JPEG", size=(3000, 2000), exif=exif)
    assert Image.open(BytesIO(original)).getexif().get_ifd(ExifTags.IFD.GPSInfo)  # the test photo does carry a position

    from fastapi.testclient import TestClient

    from app.main import app

    with TestClient(app) as client:
        account(client, "host@example.com")
        place_id = live_place(client)
        assert upload(client, place_id, original).status_code == 201
        [url] = client.get(f"/api/places/{place_id}").json()["photos"]
        big = Image.open(BytesIO(client.get(url).content))
        small = Image.open(BytesIO(client.get(url.replace(".webp", "-sm.webp")).content))
    assert not big.getexif() and not small.getexif()
    assert max(big.size) == 1600 and max(small.size) == 400


def test_a_file_that_only_starts_like_an_image_is_refused(client):
    account(client, "host@example.com")
    place_id = live_place(client)
    fake = upload(client, place_id, b"\xff\xd8\xff\xe0" + b"\x00" * 100)
    assert (fake.status_code, fake.json()["detail"]) == (415, "bad_photo")


def test_a_photo_that_is_turned_by_its_orientation_is_stored_upright(client):
    exif = Image.Exif()
    exif[ExifTags.Base.Orientation] = 6  # the phone was held sideways
    account(client, "host@example.com")
    place_id = live_place(client)
    assert upload(client, place_id, make("JPEG", size=(64, 48), exif=exif)).status_code == 201
    [url] = client.get(f"/api/places/{place_id}").json()["photos"]
    assert Image.open(BytesIO(client.get(url).content)).size == (48, 64)
