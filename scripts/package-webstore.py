#!/usr/bin/env python3
"""Package the current working tree's built extension for Chrome Web Store."""
import argparse
import json
from pathlib import Path

from package_webstore import build_webstore


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=Path("releases/webstore"))
    args = parser.parse_args()
    root = Path(__file__).resolve().parent.parent
    print(json.dumps(build_webstore(root, args.output.resolve()), ensure_ascii=False))


if __name__ == "__main__":
    main()
