FROM node:22-alpine AS frontend
WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
ENV VITE_FILES_API=/api
RUN npm run build:files

FROM python:3.12-slim
WORKDIR /app
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1
COPY backend/ ./backend/
COPY run_project.py serve.py ./
COPY --from=frontend /app/frontend/dist-files ./frontend/dist-files
EXPOSE 8000
CMD ["python", "serve.py"]
