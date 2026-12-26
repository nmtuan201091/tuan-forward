"""Lưu trữ tệp tài liệu: local (mặc định) hoặc S3/MinIO (boto3).

- STORAGE_BACKEND=local: lưu dưới STORAGE_DIR (mặc định ./storage), key dạng shipments/<ship>/<doc>-<file>.
- STORAGE_BACKEND=s3: dùng S3_ENDPOINT_URL (vd MinIO http://minio:9000), S3_BUCKET, S3_ACCESS_KEY, S3_SECRET_KEY,
  S3_REGION; tự tạo bucket nếu S3_AUTO_CREATE_BUCKET=true; hỗ trợ presigned URL tải xuống.
"""
from __future__ import annotations

from functools import lru_cache
from pathlib import Path

from .config import settings


def is_s3() -> bool:
    return settings.storage_backend.strip().lower() == "s3"


def _local_path(key: str) -> Path:
    base = Path(settings.storage_dir).resolve()
    target = (base / key).resolve()
    if target != base and base not in target.parents:
        raise ValueError("storage key không hợp lệ")
    return target


def save_bytes(key: str, data: bytes, content_type: str) -> None:
    if is_s3():
        _s3().put_object(Bucket=settings.s3_bucket, Key=key, Body=data, ContentType=content_type)
        return
    path = _local_path(key)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)


def load_bytes(key: str) -> bytes:
    if is_s3():
        obj = _s3().get_object(Bucket=settings.s3_bucket, Key=key)
        return obj["Body"].read()
    path = _local_path(key)
    if not path.exists():
        raise FileNotFoundError(key)
    return path.read_bytes()


def delete_object(key: str) -> None:
    if is_s3():
        _s3().delete_object(Bucket=settings.s3_bucket, Key=key)
        return
    path = _local_path(key)
    if path.exists():
        path.unlink()


def presigned_download_url(key: str, filename: str, expires: int = 300) -> str | None:
    """Chỉ có khi dùng S3/MinIO; local trả None (tải qua API /download)."""
    if not is_s3():
        return None
    safe_name = filename.replace('"', "").replace("\\", "_")
    return _s3().generate_presigned_url(
        "get_object",
        Params={
            "Bucket": settings.s3_bucket,
            "Key": key,
            "ResponseContentDisposition": f'attachment; filename="{safe_name}"',
        },
        ExpiresIn=expires,
    )


@lru_cache
def _s3():
    try:
        import boto3
        from botocore.exceptions import ClientError
    except ImportError as exc:  # pragma: no cover - phụ thuộc cài đặt
        raise RuntimeError("STORAGE_BACKEND=s3 nhưng chưa cài boto3.") from exc
    client = boto3.client(
        "s3",
        endpoint_url=settings.s3_endpoint_url or None,
        aws_access_key_id=settings.s3_access_key or None,
        aws_secret_access_key=settings.s3_secret_key or None,
        region_name=settings.s3_region or "us-east-1",
    )
    if settings.s3_auto_create_bucket:
        try:
            client.head_bucket(Bucket=settings.s3_bucket)
        except ClientError:
            kwargs: dict = {"Bucket": settings.s3_bucket}
            if settings.s3_region and settings.s3_region != "us-east-1":
                kwargs["CreateBucketConfiguration"] = {"LocationConstraint": settings.s3_region}
            try:
                client.create_bucket(**kwargs)
            except Exception:
                pass  # bucket có thể đã tồn tại/không có quyền tạo — lỗi thật sẽ lộ ra ở put_object
    return client
