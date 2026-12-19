"""Big or odd digits in search parameters give a 500 instead of being ignored (as the filters promise)."""
import _be1_env as env

with env.make_client() as client:
    bad = {
        "max_price=99999999999999999999": "/api/places?max_price=99999999999999999999",
        "guests=superscript two": "/api/places?guests=%C2%B2",
        "guests=5000 digits": "/api/places?guests=" + "9" * 5000,
        "plain-language: house under 99999999999999999999": "/api/search?q=house+under+99999999999999999999",
        "plain-language: house for 99999999999999999999 people": "/api/search?q=house+for+99999999999999999999+people",
    }
    failed = 0
    for label, url in bad.items():
        code = client.get(url).status_code
        print(f"{code}  {label}")
        failed += code >= 500
    assert not failed, f"BUG: {failed} requests gave a server error"
