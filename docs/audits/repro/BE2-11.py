"""BE2-09: ?limit=-1 on /api/transport and /api/guides silently drops the last result (cars reject it with 422)."""
from _env import make_client, ROOT  # noqa

with make_client() as client:
    for path in ("/api/transport", "/api/guides"):
        all_ = client.get(path).json()
        cut = client.get(path, params={"limit": -1})
        print(path, "all:", len(all_), "limit=-1:", cut.status_code, len(cut.json()) if cut.status_code == 200 else "")
        assert cut.status_code == 422 or len(cut.json()) == len(all_), "last item dropped"
    print("PASS")
