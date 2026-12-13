"""Small Plane client for the /ticket skill.

Token: set PLANE_API_KEY, or PLANE_TOKEN_FILE to the CSV downloaded from Plane.
"""

import csv
import json
import os
import sys
import urllib.request

BASE = "https://api.plane.so/api/v1/workspaces/bnb-salman/projects/2d88b0b0-f1ad-4444-9267-ba36aaa5a88e"


def token() -> str:
    if os.environ.get("PLANE_API_KEY"):
        return os.environ["PLANE_API_KEY"]
    path = os.environ.get("PLANE_TOKEN_FILE")
    if not path:
        sys.exit("Set PLANE_API_KEY or PLANE_TOKEN_FILE.")
    with open(path, encoding="utf-8-sig", newline="") as f:
        return list(csv.DictReader(f))[-1]["Secret key"].strip()


def call(path: str, data: dict | None = None, method: str = "GET"):
    request = urllib.request.Request(
        f"{BASE}/{path}",
        data=json.dumps(data).encode() if data else None,
        method=method,
        headers={"X-API-Key": token(), "Content-Type": "application/json", "User-Agent": "ticket-skill"},
    )
    with urllib.request.urlopen(request, timeout=30) as response:
        return json.load(response)


def main(args: list[str]) -> None:
    if not args or args[0] not in ("list", "show", "move"):
        sys.exit('usage: plane.py list | show <number> | move <number> "<column>"')

    states = {s["id"]: s["name"] for s in call("states/")["results"]}
    items = {i["sequence_id"]: i for i in call("work-items/?per_page=100")["results"]}

    if args[0] == "list":
        for number, item in sorted(items.items()):
            print(number, states.get(item["state"]), item["priority"], item["name"], sep=" | ")
        return

    item = items.get(int(args[1]))
    if not item:
        sys.exit(f"No issue {args[1]}.")

    if args[0] == "show":
        print(item["name"])
        print(f"column: {states.get(item['state'])}, priority: {item['priority']}")
        print(item.get("description_html") or "(no description)")
        return

    wanted = next((id for id, name in states.items() if name.lower() == args[2].lower()), None)
    if not wanted:
        sys.exit(f"Columns: {', '.join(states.values())}")
    call(f"work-items/{item['id']}/", {"state": wanted}, "PATCH")
    print(f"Moved {args[1]} to {states[wanted]}.")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main(sys.argv[1:])
