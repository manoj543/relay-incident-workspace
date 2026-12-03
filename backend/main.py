import os
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from .models import (
    Incident,
    NewIncident,
    Owner,
    Priority,
    Service,
    Status,
    Update,
    Workspace,
)
from .store import Store

ROOT = Path(__file__).resolve().parents[1]
COOKIE = "relay_workspace"


def create_app(database: Path, dist: Path, secure_cookie: bool = False) -> FastAPI:
    store = Store(database)

    @asynccontextmanager
    async def lifespan(_app):
        store.initialize()
        yield

    app = FastAPI(title="Relay Incident API", version="1.0.0", lifespan=lifespan)

    @app.get("/api/health")
    def health():
        return {"status": "ok"}

    @app.post("/api/workspace", response_model=Workspace)
    def workspace(request: Request, response: Response):
        token, incidents = store.open_workspace(request.cookies.get(COOKIE))
        response.set_cookie(
            COOKIE,
            token,
            httponly=True,
            secure=secure_cookie,
            samesite="lax",
            max_age=30 * 86400,
            path="/api",
        )
        response.headers["Cache-Control"] = "no-store"
        return Workspace(
            incidents=incidents,
            statuses=list(Status),
            services=list(Service),
            owners=list(Owner),
            priorities=list(Priority),
        )

    @app.post("/api/incidents", response_model=Incident, status_code=201)
    def create(data: NewIncident, request: Request):
        return store.create(request.cookies.get(COOKIE), data)

    @app.patch("/api/incidents/{incident_id}", response_model=Incident)
    def update(incident_id: int, data: Update, request: Request):
        return store.update(request.cookies.get(COOKIE), incident_id, data)

    # Only known client routes receive index.html. Missing assets and API paths keep their 404s.
    if (dist / "assets").is_dir():
        app.mount("/assets", StaticFiles(directory=dist / "assets"), name="assets")

    @app.get("/favicon.svg", include_in_schema=False)
    def favicon():
        if not (dist / "favicon.svg").is_file():
            raise HTTPException(404)
        return FileResponse(dist / "favicon.svg")

    @app.get("/", include_in_schema=False)
    @app.get("/incidents", include_in_schema=False)
    def client():
        if not (dist / "index.html").is_file():
            raise HTTPException(
                503, "Build the React client with npm run build, or use the Vite development URL."
            )
        return FileResponse(dist / "index.html", headers={"Cache-Control": "no-cache"})

    return app


app = create_app(
    Path(os.getenv("RELAY_DB", str(ROOT / "data" / "relay.sqlite3"))),
    ROOT / "dist",
    secure_cookie=os.getenv("COOKIE_SECURE", "").lower() == "true",
)
