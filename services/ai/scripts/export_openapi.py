"""Export the AI service OpenAPI contract that services/api generates its client types from.

Usage: python scripts/export_openapi.py <output> [--check]
Reads no environment variables, no .env and no network. --check compares only and never writes.
"""

import argparse
import json
import sys
from pathlib import Path

from nouri_pilot_ai.app import create_app
from nouri_pilot_ai.core.settings import Settings


def render_openapi() -> str:
    # model_construct skips env, .env and validation: create_app reads only app_env while building
    # the routes, so unrelated shell variables (or a missing token) cannot break the export.
    settings = Settings.model_construct(app_env="development")
    schema = create_app(settings).openapi()
    return json.dumps(schema, indent=2, sort_keys=True, ensure_ascii=False) + "\n"


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Export the AI service OpenAPI contract.")
    parser.add_argument("output", type=Path)
    parser.add_argument("--check", action="store_true", help="exit 1 if the file is stale")
    args = parser.parse_args(argv)
    output: Path = args.output
    rendered = render_openapi()

    if args.check:
        current = output.read_text(encoding="utf-8") if output.exists() else None
        if current != rendered:
            print(
                "contracts/ai.openapi.json is stale: run `just contracts-generate`", file=sys.stderr
            )
            return 1
        return 0

    output.write_text(rendered, encoding="utf-8")
    return 0


if __name__ == "__main__":
    sys.exit(main())
