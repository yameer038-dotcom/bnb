"""Score the AI search on the dialect and slang examples, using the real model.

    python -m app.check_ai_search

Each run sends about 17 short searches to Claude Haiku: a fraction of a cent.
Needs `ant auth login` or ANTHROPIC_API_KEY.
"""

import json
import sys
from pathlib import Path

from .ai_search import ask_model

EXAMPLES = Path(__file__).resolve().parent.parent / "tests" / "search_examples.json"


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    examples = json.loads(EXAMPLES.read_text(encoding="utf-8"))
    passed = 0
    for example in examples:
        service, filters = ask_model(example["q"])
        got = {"service": service, **filters.model_dump()}
        wrong = []
        for key, value in example["expect"].items():
            ok = set(value) <= set(got[key]) if isinstance(value, list) else got[key] == value
            if not ok:
                wrong.append(f"{key}: wanted {value}, got {got[key]}")
        passed += not wrong
        print(("PASS " if not wrong else "FAIL ") + example["q"] + ("" if not wrong else "\n     " + "; ".join(wrong)))
    print(f"\n{passed} of {len(examples)} understood correctly")


if __name__ == "__main__":
    main()
