#!/usr/bin/env python3
"""Quét secret trong file tracked (và tuỳ chọn toàn bộ lịch sử git) cho repo public.

Không in giá trị secret ra log — chỉ in đường dẫn/dòng/loại để tránh vô tình làm lộ thêm.
Chạy: python scripts/check_secrets.py [--history]
"""
from __future__ import annotations

import re
import subprocess
import sys

PATTERNS = {
    "private_key": re.compile(r"-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----"),
    "github_token": re.compile(r"\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}\b"),
    "api_key_sk": re.compile(r"\bsk-[A-Za-z0-9_-]{20,}\b"),
    "aws_access_key": re.compile(r"\bAKIA[0-9A-Z]{16}\b"),
    "google_api_key": re.compile(r"\bAIza[0-9A-Za-z_-]{20,}\b"),
    "slack_token": re.compile(r"\bxox[baprs]-[A-Za-z0-9-]{10,}\b"),
    "gmail_app_password": re.compile(r"\b[a-z]{4}(?: [a-z]{4}){3}\b"),
    "secret_assignment": re.compile(
        r"(?i)\b(?:GMAIL_APP_PASSWORD|TRAQO_API_KEY|(?:GMAIL|OUTLOOK)_OAUTH_CLIENT_SECRET|"
        r"RAG_LLM_API_KEY|RAG_EMBEDDING_API_KEY|S3_SECRET_KEY|REDIS_URL|DATABASE_URL|"
        r"DEV_ADMIN_PASSWORD|DEV_USER_PASSWORD)\b"
        r"(?:\s*:\s*[^=\n]+)?=\s*[\"']?([^\s\"'#]+)"
    ),
}

# Giá trị demo/placeholder được phép xuất hiện trong tài liệu/test (không phải secret thật)
ALLOW_VALUES = {
    "abcd", "efgh", "ijkl", "mnop", "abcd efgh ijkl mnop", "abcdefghijklmnop", "123456", "admin", "staff", "logiai", "minioadmin",
    "...", "<...>", "<key>", "<token>", "<secret>", "change-me", "changeme", "secret", "dummy",
}
ALLOW_SUBSTRINGS = ("example", "placeholder", "your-", "your_", "replace", "xx", "${", "<", ">", "```", "...")


def _value_allowed(value: str, pattern_name: str) -> bool:
    v = (value or "").strip().strip("\"'`")
    low = v.lower()
    if not v:
        return True
    if v in ALLOW_VALUES or low in ALLOW_VALUES:
        return True
    if any(s in low for s in ALLOW_SUBSTRINGS):
        return True
    if pattern_name == "gmail_app_password" and re.fullmatch(r"[a-z]{4}(?: [a-z]{4}){3}", v):
        return v == "abcd efgh ijkl mnop"
    if pattern_name == "secret_assignment":
        if low.startswith(("$", "{", "refs/", "sqlite:", "postgresql://", "redis://localhost")):
            return True
        if "/" in v and not v.startswith(("/tmp", "/data")):
            return True
    return False


def scan_lines(lines, location_prefix="", start_line=1):
    hits = []
    for lineno, line in enumerate(lines, start=start_line):
        for name, pat in PATTERNS.items():
            for match in pat.finditer(line):
                value = match.group(1) if match.lastindex else match.group(0)
                if name == "gmail_app_password":
                    if not re.search(r"(?i)gmail|app.?password|smtp", line):
                        continue
                if _value_allowed(value, name):
                    continue
                hits.append((f"{location_prefix}:{lineno}", name))
    return hits


def tracked_files():
    out = subprocess.run(["git", "ls-files", "-z"], capture_output=True, check=True).stdout.decode()
    return [f for f in out.split("\0") if f]


def scan_history():
    proc = subprocess.Popen(
        ["git", "log", "--all", "-p", "--no-color"],
        stdout=subprocess.PIPE,
        stderr=subprocess.DEVNULL,
        text=True,
        errors="replace",
    )
    commit = ""
    file = ""
    hits = []
    for line in proc.stdout:
        if line.startswith("commit "):
            commit = line.split()[1][:12]
        elif line.startswith("+++ b/"):
            file = line[6:].strip()
        elif line.startswith("+") and not line.startswith("+++"):
            for loc, name in scan_lines([line[1:]], f"{commit}:{file}", 0):
                hits.append((loc, name))
    proc.wait()
    return hits


def main() -> int:
    history = "--history" in sys.argv
    hits = []
    for path in tracked_files():
        try:
            with open(path, "r", encoding="utf-8", errors="ignore") as fh:
                hits.extend(scan_lines(fh.read().splitlines(), path))
        except (OSError, UnicodeError):
            continue
    if history:
        hits.extend(scan_history())
    seen = []
    for item in hits:
        if item not in seen:
            seen.append(item)
    if seen:
        print(f"SECURITY: phát hiện {len(seen)} dòng có thể chứa secret (giá trị đã được ẩn):")
        for loc, name in seen[:100]:
            print(f"  {loc} [{name}]")
        print("Hãy xóa/rotate secret và không commit lại; kiểm tra .env local.")
        return 1
    print("SECURITY: không phát hiện secret thật trong " + ("working tree + git history" if history else "tracked files") + ".")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
