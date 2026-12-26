#!/usr/bin/env bash
# Kích hoạt GitHub Actions CI: copy deploy/ci/github-actions-ci.yml → .github/workflows/ci.yml.
# Lưu ý: push file trong .github/workflows cần credential/token có scope `workflow`
# (OAuth App/PAT). Sau khi push, mở tab Actions trên GitHub để xem kết quả.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
mkdir -p "$ROOT/.github/workflows"
cp "$ROOT/deploy/ci/github-actions-ci.yml" "$ROOT/.github/workflows/ci.yml"
echo "Đã copy → .github/workflows/ci.yml"
echo "Chạy tiếp:"
echo "  git add .github/workflows/ci.yml && git commit -m 'ci: enable GitHub Actions' && git push"
