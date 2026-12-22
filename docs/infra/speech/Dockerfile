FROM python:3.12-slim
WORKDIR /speech
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt && useradd -u 10001 speech && install -d -o speech /models
COPY server.py .
ENV HF_HOME=/models HF_HUB_DISABLE_TELEMETRY=1
USER speech
CMD ["python", "server.py"]
