"""Rà soát task do workflow tạo (task-wf-*) có assignee lệch owner lô hàng.

Mặc định chỉ báo cáo (dry-run); thêm --apply để gán lại assignee = owner lô + ghi audit.
Ví dụ:
    cd backend
    .venv/bin/python scripts/review_workflow_assignees.py
    .venv/bin/python scripts/review_workflow_assignees.py --apply
"""
import argparse
import sys
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[1]
if str(BACKEND) not in sys.path:
    sys.path.insert(0, str(BACKEND))

from app import workflow_engine  # noqa: E402
from app.database import SessionLocal  # noqa: E402


def main() -> int:
    for stream in (sys.stdout, sys.stderr):
        try:
            stream.reconfigure(encoding="utf-8", errors="replace")
        except (AttributeError, ValueError):
            pass
    parser = argparse.ArgumentParser(description="Review workflow-generated task assignees")
    parser.add_argument("--apply", action="store_true", help="Gán lại assignee = owner lô (mặc định chỉ báo cáo)")
    args = parser.parse_args()
    with SessionLocal() as db:
        result = workflow_engine.review_workflow_task_assignees(db, apply=args.apply)
    print(
        f"Đã kiểm {result['checked']} task workflow; lệch owner: {result['changed']}; "
        + ("đã áp dụng" if result["applied"] else "chưa áp dụng (dry-run)")
    )
    for ch in result["changes"][:50]:
        print(f"  {ch['taskId']} · {ch['shipmentId']} · '{ch['title']}': {ch['oldAssignee']!r} -> {ch['newAssignee']!r}")
    if len(result["changes"]) > 50:
        print(f"  … và {len(result['changes']) - 50} task khác")
    return 0


if __name__ == "__main__":
    sys.exit(main())
