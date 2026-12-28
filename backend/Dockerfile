FROM python:3.12-slim
WORKDIR /app
COPY requirements.lock.txt .
RUN pip install --no-cache-dir -r requirements.lock.txt
COPY pyproject.toml .
COPY src/diamyn/ src/diamyn/
RUN pip install --no-cache-dir --no-deps . && mkdir /data && chown 10001:10001 /data
USER 10001:10001
ENV DIAMYN_DATA_DIR=/data
EXPOSE 8080
CMD ["gunicorn", "--bind", "0.0.0.0:8080", "--workers", "1", "--threads", "8", "--timeout", "120", "diamyn.app:create_app()"]
