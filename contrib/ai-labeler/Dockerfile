FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /app
COPY labeler.py ./

# Runtime state and API tokens are mounted under /data and /run/secrets.
ENTRYPOINT ["python", "/app/labeler.py"]
CMD ["run"]
