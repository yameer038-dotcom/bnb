"""BE3 routes: the health route and the page route are registered for GET only, and FastAPI does not add HEAD for
them. Uptime monitors (many use HEAD by default), `curl -I` and link checkers get 405 from /api/health and from every page,
and a POST to an unknown /api/... address answers 405 (the page route matches the path) instead of 404.
Run: python docs/audits/repro/BE3-18.py   (fails today; passes when HEAD works and an unknown API address is 404)."""
import _be3_env as env

client = env.make_client()
answers = {
    "HEAD /api/health": client.head("/api/health").status_code,
    "HEAD / (the app page)": client.head("/").status_code,
    "POST /api/no-such-route": client.post("/api/no-such-route").status_code,
}
for label, code in answers.items():
    print(f"{label:26} -> {code}")
assert answers["HEAD /api/health"] == 200 and answers["POST /api/no-such-route"] == 404, "BUG: HEAD refused / unknown API route is 405"
