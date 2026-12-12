FROM ghcr.io/astral-sh/uv:python3.13-bookworm-slim

WORKDIR /app
ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy

# Install deps from the lockfile first, so this layer is cached.
COPY pyproject.toml uv.lock ./
RUN uv sync --frozen --no-dev

# Code lives in public/ (served as static files), so keep .venv outside it.
COPY public/ ./public/
WORKDIR /app/public
ENV PATH="/app/.venv/bin:$PATH"
EXPOSE 8000
CMD ["uvicorn", "server:app", "--host", "0.0.0.0", "--port", "8000"]
