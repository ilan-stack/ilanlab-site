FROM python:3.12-alpine
WORKDIR /app
COPY app.py dashboard.html tokens.css ./
ENV PYTHONUNBUFFERED=1 PORT=8000
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://127.0.0.1:8000/healthz || exit 1
CMD ["python", "app.py"]
