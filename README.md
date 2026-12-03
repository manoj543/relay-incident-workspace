# Relay · Incident workspace

Relay is a React and TypeScript app for the engineer taking over an on-call shift. It answers three questions at a glance. Which services are affected? What needs attention first? What did the previous responder learn?

A small FastAPI service gives each visitor a working demo with **36 fictional incidents across five services**. Open it in two separate browser profiles and each starts with its own copy.

![Relay overview showing incident volume, service health and the priority queue](docs/overview.jpg)

## Try a handoff in 90 seconds

1. On **Overview**, select **Payments API** in Service health. The incident list opens with that service filter in the URL.
2. Switch to **Board** and open **Checkout authorization timeouts**. Change its status to **Monitoring**, assign an owner and add a response note.
3. Select **Save update**, then refresh. Your note and assignment appear in the incident timeline. Return to **Overview** to see the change in context.
4. Set the incident to **Resolved**. The open and critical counts fall, and today's resolution total increases. You can also drag a card between board columns.

<details>
<summary>View the triage board</summary>

![Four incident status columns with draggable cards, assignees and priority labels](docs/board.jpg)

</details>

## Where to look in the frontend

| Interaction | React implementation | Source |
| --- | --- | --- |
| Reload a filtered view or navigate back | React Router keeps search, filters, sort order, page, layout and the open incident in the URL. A deferred search value keeps input responsive. | [Incident explorer](frontend/src/features/Incidents.tsx) |
| Move a card between columns | A TanStack Query mutation updates the cached incident immediately, restores it on failure and fetches the authoritative version. The board and overview read the same cache. | [Server state and mutations](frontend/src/lib/api.ts) |
| Edit the same incident in two tabs | A version check rejects a stale save. The drawer can load the latest values while preserving the typed note. A create request has an idempotency key so a retry returns the original incident. | [Incident forms](frontend/src/features/IncidentDialogs.tsx) |
| Inspect activity and health | UTC day buckets, median resolution time and severity histories are calculated from the incidents and their transition events. The chart supports pointer, arrow keys, Home and End. | [Overview](frontend/src/features/Overview.tsx) · [Analytics](frontend/src/lib/analytics.ts) |
| Work with a keyboard or a phone | Native modal dialogs contain focus and restore it on close. A status select supports the same moves as dragging. Card layouts and table columns adapt to screen width. | [UI primitives](frontend/src/components/Primitives.tsx) · [Styles](frontend/src/styles.css) |
| Recover from a failed save | Component tests exercise the UI through accessible controls, including a failed optimistic update and preservation of the response draft. | [Interaction tests](frontend/src/features/workspace.test.tsx) |

**How the numbers work.** Open means any status other than Resolved. Resolutions counts transitions into Resolved during the last seven UTC calendar days. Median resolution measures opening to the latest resolution for incidents currently resolved in that window. Service health reflects the highest priority of open incidents. P1 is Disrupted, P2 is Degraded, and P3 or P4 is Watching. With none open, the service is Operational. Each colored strip records the peak state for that day.

## Run locally

Use **Node.js 22.12+** and **Python 3.12**. Run the commands from the repository root. The development launcher finds the local Python environment automatically.

**Windows PowerShell**

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
npm ci
npm run dev
```

**macOS or Linux**

```bash
python3.12 -m venv .venv
./.venv/bin/python -m pip install -r requirements.txt
npm ci
npm run dev
```

Open the Vite URL printed in the terminal, normally [localhost:5173](http://localhost:5173). Vite forwards browser requests under `/api` to FastAPI on port 8000. React edits hot-reload. Restart the command after editing Python. Press Ctrl+C to stop both processes. Open the API reference at [localhost:8000/docs](http://localhost:8000/docs).

## Deploy from GitHub to Render

The root [Dockerfile](Dockerfile) builds the React app with Node, then copies the compiled assets into a Python image. FastAPI serves the React pages, assets and API from **one origin on one port**. The app runs with demo data and requires no API keys.

### Using a Blueprint

1. Push the repository to GitHub. In the Render Dashboard, select **New → Blueprint**, connect the GitHub repository and select the branch to deploy.
2. Review the single Free web service in [render.yaml](render.yaml) and create the Blueprint.
3. Open the service URL after the first deploy. Check `/api/health` for `{"status":"ok"}` and open `/incidents?view=board` to verify a direct React route.

The Blueprint sets `autoDeployTrigger: checksPass`. Subsequent pushes to the linked branch deploy after the [GitHub Actions checks](.github/workflows/ci.yml) pass. The workflow needs no Render deploy hook.

### Using a Web Service

In **New → Web Service**, connect the repository through the Git provider and use these settings.

| Dashboard field | Value |
| --- | --- |
| Branch | The branch containing the project, usually `main` |
| Language / runtime | Docker |
| Root Directory | Leave blank |
| Dockerfile Path | `./Dockerfile` |
| Instance type | Free |
| Health Check Path | `/api/health` |
| Environment variable | `COOKIE_SECURE=true` |
| Auto-Deploy | After CI Checks Pass |

The Docker image supplies the start command and binds Uvicorn to `0.0.0.0:$PORT`. Render assigns the service URL.

**Demo storage.** SQLite persists changes across browser refreshes. The cookie identifies this browser's workspace for up to 30 days, and inactive workspaces are pruned. Render's Free service uses an ephemeral filesystem. A restart, redeploy or idle spin-down can reset the database and restore the sample data on the next visit. For a durable single-instance deployment, attach a persistent disk and set `RELAY_DB` to a path on that disk.

[Render Docker deployments](https://render.com/docs/docker) · [Blueprint reference](https://render.com/docs/blueprint-spec) · [CI-gated deployments](https://render.com/docs/deploys#integrating-with-ci) · [Free instance storage](https://render.com/docs/free#local-files-lost-on-redeploy)

## Verify the project

```bash
npm test
npm run build
```

For API tests, activate the virtual environment you created above or substitute its Python executable for `python`.

```bash
python -m pip install -r backend/requirements-test.txt
python -m unittest discover -s backend/tests -v
```

To exercise the production container locally with Docker installed:

```bash
docker build -t relay-incident-workspace .
docker run --rm -p 10000:10000 relay-incident-workspace
```

Open [localhost:10000](http://localhost:10000). The GitHub workflow also builds the image and probes the health endpoint and the `/incidents` client route.

## Small API surface

| Method | Path | Purpose |
| --- | --- | --- |
| POST | `/api/workspace` | Provision or resume a browser workspace, set its HttpOnly cookie and return its incidents and form options |
| POST | `/api/incidents` | Validate and create an incident with a client-generated request ID |
| PATCH | `/api/incidents/{id}` | Apply a versioned status, owner or note update and append a timeline event |
| GET | `/api/health` | Lightweight readiness probe |
| GET | `/docs` | Interactive FastAPI documentation |

[FastAPI routes](backend/main.py) · [Request and response models](backend/models.py) · [SQLite transactions](backend/store.py) · [Scenario data](backend/seed.py)
