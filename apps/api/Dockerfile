FROM python:3.13-slim

WORKDIR /app

# 安装系统级 FFmpeg 与 gifsicle（确保生产环境高质量 <=5MiB GIF 压缩）
RUN apt-get update \
    && apt-get install -y --no-install-recommends ffmpeg gifsicle \
    && rm -rf /var/lib/apt/lists/*

COPY apps/api/requirements.txt /app/apps/api/requirements.txt
RUN pip install --no-cache-dir -r /app/apps/api/requirements.txt

COPY apps/api /app/apps/api
COPY themes /app/themes

WORKDIR /app/apps/api
EXPOSE 8765

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8765", "--workers", "2"]
