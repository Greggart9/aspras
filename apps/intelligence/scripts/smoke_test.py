#!/usr/bin/env python3
"""Run the ASPRAS semantic smoke-test dataset and print real local timings."""
from __future__ import annotations

from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from evaluation.run_embedding_smoke_test import main

if __name__ == "__main__":
    raise SystemExit(main())
