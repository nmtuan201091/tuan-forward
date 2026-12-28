FROM python:3.12-slim

WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 AUTO_CREATE_TABLES=false

# OCR local (Tesseract + tiếng Việt) và poppler-utils (pdftotext/pdftoppm cho PDF)
RUN apt-get update \
    && apt-get install -y --no-install-recommends tesseract-ocr tesseract-ocr-eng tesseract-ocr-vie poppler-utils \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt

COPY seed_data.json alembic.ini ./
COPY alembic ./alembic
COPY knowledge ./knowledge
COPY app ./app
COPY entrypoint.sh ./
RUN chmod +x entrypoint.sh

EXPOSE 8000
# Chạy alembic upgrade head rồi mới khởi động uvicorn (xem entrypoint.sh)
CMD ["./entrypoint.sh", "uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
