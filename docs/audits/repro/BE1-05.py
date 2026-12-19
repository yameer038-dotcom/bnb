"""A name of only spaces passes the length check and is stored as an empty name."""
import _be1_env as env

with env.make_client() as client:
    r = client.post("/api/auth/signup", json={"email": "a@example.com", "password": "long enough", "name": "     ", "role": "guest"})
    print(r.status_code, r.json())
    assert r.status_code != 201 or r.json()["name"].strip(), "BUG: account with an empty name"
