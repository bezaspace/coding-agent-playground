#!/usr/bin/env python3
"""Small JSON bridge around the Daytona Python SDK.

The TypeScript harness stays provider-agnostic. Real sandbox lifecycle and
process execution happen here through Daytona's Python SDK.
"""

from __future__ import annotations

import json
import os
import sys
from typing import Any


def emit(payload: dict[str, Any]) -> None:
    print(json.dumps(payload))


def main() -> int:
    try:
        from daytona import Daytona
    except Exception:
        try:
            from daytona_sdk import Daytona
        except Exception as exc:  # pragma: no cover - depends on optional SDK
            emit({"ok": False, "error": f"Daytona Python SDK is not installed: {exc}"})
            return 0

    payload = json.loads(sys.stdin.read() or "{}")
    op = payload.get("op")
    try:
        daytona = Daytona()
        if op == "create":
            sandbox = daytona.create()
            emit({"ok": True, "id": getattr(sandbox, "id", getattr(sandbox, "sandbox_id", None))})
        elif op == "exec":
            sandbox = daytona.get(payload["id"])
            response = sandbox.process.exec(
                payload["command"],
                cwd=payload.get("cwd"),
                env=payload.get("env") or None,
                timeout=payload.get("timeout"),
            )
            emit({
                "ok": True,
                "exitCode": getattr(response, "exit_code", 0),
                "result": getattr(response, "result", ""),
            })
        elif op == "upload":
            sandbox = daytona.get(payload["id"])
            sandbox.fs.upload_file(payload["source"], payload["destination"])
            emit({"ok": True})
        elif op == "delete":
            sandbox = daytona.get(payload["id"])
            if hasattr(sandbox, "delete"):
                sandbox.delete()
            else:
                daytona.delete(sandbox)
            emit({"ok": True})
        else:
            emit({"ok": False, "error": f"unknown op: {op}"})
    except Exception as exc:  # pragma: no cover - depends on remote service
        emit({"ok": False, "error": str(exc)})
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
