# Production Dockerfile for your Python API on GCP Cloud Run
FROM python:3.11-slim
WORKDIR /app
COPY . .
ENV PIP_PROGRESS_BAR=off
RUN pip install --no-cache-dir -r requirements.txt

# Use uvicorn for FastAPI or gunicorn for Flask
# Change the CMD if you use Flask/gunicorn
CMD ["gunicorn", "-b", "0.0.0.0:8080", "--timeout", "0", "app:app"]
