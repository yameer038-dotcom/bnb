"""BE3 photos: add_photo reads the place (and its photo list) BEFORE it waits for the upload body, and writes
`[*place.photos, name]` afterwards. Two uploads that overlap (the host has the page open in two tabs, or a phone and a
laptop) both start from the same list, so the second save overwrites the first: both answers say 201, one picture is
gone from the listing and its files stay on disk for ever.  Forced by uploading from two threads at the same moment.
Run: python docs/audits/repro/BE3-19.py   (fails today; passes when both pictures are on the place)."""
import os
import threading
from io import BytesIO
from pathlib import Path

import _be3_env as env

client = env.make_client()
from helpers import account, live_place  # noqa: E402
from PIL import Image  # noqa: E402


def jpeg(colour):
    out = BytesIO()
    Image.new("RGB", (4000, 3000), colour).save(out, "JPEG")  # big enough to take a moment to process
    return out.getvalue()


account(client, "host@example.com")
lost = 0
ROUNDS = 12
for _ in range(ROUNDS):
    place_id = live_place(client)
    gate = threading.Barrier(2)

    def upload(data):
        gate.wait()
        client.post(f"/api/host/places/{place_id}/photos", content=data, headers={"Content-Type": "image/jpeg"})

    threads = [threading.Thread(target=upload, args=(jpeg(c),)) for c in ("green", "red")]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    lost += len(client.get(f"/api/host/places/{place_id}").json()["photos"]) < 2
files = len([p for p in Path(os.environ["UPLOADS_DIR"]).glob("*.webp") if not p.name.endswith("-sm.webp")])
print(f"{lost} of {ROUNDS} double uploads lost a picture; picture files on disk: {files} (expected {2 * ROUNDS} if none were lost, but the lost ones are not on any place)")
assert lost == 0, "BUG: one of two simultaneous uploads is lost (its file stays on disk, unreferenced)"
