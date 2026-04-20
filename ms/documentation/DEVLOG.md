# DockerVision — Complete Development Log

> A browser-based Docker management platform built from scratch. Every operation you can do with the Docker CLI is achievable from the UI — including an interactive terminal, real-time streaming metrics, multi-user workspaces, and collaboration via email invitations.

---

## Table of Contents

1. [Project Goal](#1-project-goal)
2. [Technology Stack](#2-technology-stack)
3. [System Architecture](#3-system-architecture)
4. [Authentication System](#4-authentication-system)
5. [Docker Integration](#5-docker-integration)
6. [Real-Time Streaming](#6-real-time-streaming)
7. [Integrated Terminal](#7-integrated-terminal)
8. [Container Management](#8-container-management)
9. [Image Management](#9-image-management)
10. [Network Topology](#10-network-topology)
11. [Workspace & Multi-User System](#11-workspace--multi-user-system)
12. [Email Invitation System](#12-email-invitation-system)
13. [Frontend Architecture](#13-frontend-architecture)
14. [Problems & Solutions](#14-problems--solutions)
15. [Current State](#15-current-state)
16. [Planned AWS Deployment](#16-planned-aws-deployment)
17. [Whats Next](#17-whats-next)

---

## 1. Project Goal

Replace the Docker CLI and Docker Desktop for day-to-day operations. The platform connects directly to the Docker daemon and exposes the entire Docker environment as an interactive, real-time dashboard that multiple people can use simultaneously with different permission levels.

Core principles:
- **Zero CLI required** — every Docker command achievable from the UI
- **Real-time first** — stats, logs, and events stream live via WebSocket
- **Multi-user** — workspaces with role-based access control
- **Self-service** — anyone can sign up, no manual admin provisioning

---

## 2. Technology Stack

### Backend
| Technology | Role |
|---|---|
| FastAPI (Python 3.12) | Async REST API + WebSocket server |
| Docker SDK for Python | Communicates with Docker daemon |
| SQLAlchemy (async) | ORM with async PostgreSQL driver |
| asyncpg | High-performance PostgreSQL async driver |
| Redis | Stores JWT refresh tokens, enables instant logout |
| passlib + bcrypt | Password hashing |
| python-jose | JWT encode/decode |
| smtplib | Email invitation sending |

### Frontend
| Technology | Role |
|---|---|
| React 18 | UI framework with concurrent rendering |
| Vite | Build tool with hot module replacement |
| Zustand | Lightweight global state (auth, UI, workspace) |
| TanStack Query | Server state, caching, background refetch |
| Axios | HTTP client with request/response interceptors |
| xterm.js | Full terminal emulator in the browser |
| D3.js | Network topology force-directed graph |
| Chart.js | CPU/memory rolling charts |
| Framer Motion | Card animations and hover transitions |

### Infrastructure
| Technology | Role |
|---|---|
| PostgreSQL 16 | Stores users, workspaces, invitations, audit logs |
| Redis 7 | JWT refresh token store, pub/sub |
| Nginx | Reverse proxy, WebSocket upgrade, path routing |
| Docker Compose | Local development orchestration |

---

## 3. System Architecture

### How a request flows

When you click "Stop container" in the UI, here is the exact journey:

1. React calls `POST /api/containers/{id}/stop` via axios
2. Axios interceptor reads the JWT from localStorage and attaches it as `Authorization: Bearer` header. It also attaches the active workspace ID as `X-Workspace-ID` header
3. Nginx receives the request and routes `/api/*` to the FastAPI backend on port 8000
4. FastAPI's dependency injection extracts the token, decodes it, and loads the user from PostgreSQL
5. The `require_operator` dependency checks that the user has at least operator role
6. The containers API calls `client.api.stop(container_id)` via the Docker SDK
7. The Docker SDK sends the stop command to the Docker daemon over TCP (`host.docker.internal:2375`)
8. The daemon stops the container and returns
9. FastAPI returns `{"status": "stopped"}` to the browser
10. TanStack Query invalidates the `containers` cache, triggering a background refetch
11. The container card updates to show "exited" state

### WebSocket flow

For live data (stats, logs, terminal), the flow is different. The browser opens a persistent WebSocket connection directly to the backend. The backend then streams data from Docker in a loop, forwarding each chunk to the browser as binary or JSON frames.

### Local topology

```
Browser (http://localhost:8080)
    ↓
Nginx (port 8080)
    ├── /api, /auth, /ws, /health  →  FastAPI (port 8000)
    └── /                          →  Vite dev server (internal)

FastAPI
    ├── PostgreSQL (port 5432)
    ├── Redis (port 6379)
    └── Docker daemon (tcp://host.docker.internal:2375)
```

---

## 4. Authentication System

### Sign up flow

Any person can create an account without an existing admin. On registration:
- Username and email uniqueness are checked in PostgreSQL
- Password is hashed with bcrypt (work factor 12)
- A `User` record is created
- A `Workspace` record is automatically created for them (named after their username)
- A `WorkspaceMember` record links them to that workspace as admin
- They are immediately the admin of their own isolated environment

### Login flow

1. User submits username and password
2. Backend fetches user from DB and verifies password with bcrypt
3. Two tokens are issued:
   - **Access token** — JWT, signed with HS256, expires in 15 minutes, stored in browser memory (Zustand + localStorage)
   - **Refresh token** — random 64-char URL-safe string, stored in Redis with 7-day TTL, sent as HttpOnly cookie
4. The access token payload includes user ID, username, `is_platform_admin` flag, and list of workspace IDs the user belongs to

### Token refresh flow

When a request gets a 401:
- Axios interceptor catches it
- Sends the refresh token cookie to `POST /auth/refresh`
- Backend looks up the refresh token in Redis — if valid, issues a new access token and rotates the refresh token (old one deleted, new one stored)
- Original request is retried with the new token

### Logout

Calling logout deletes the refresh token from Redis immediately. Even if someone has an old access token, it expires in 15 minutes with no way to refresh. localStorage is cleared and the user is redirected to login.

### Role-based access

Three roles exist per workspace:
- **Viewer** — can read everything (list containers, view logs, view stats). No mutations.
- **Operator** — can start, stop, create, remove containers and images. Cannot manage users or prune system.
- **Admin** — full access including workspace member management and system operations.

Role is stored in the `WorkspaceMember` table, not on the User. This means one person can be admin in their workspace and viewer in someone else's workspace simultaneously.

---

## 5. Docker Integration

### Connecting to the daemon

The Docker SDK for Python is used for all Docker operations. On Windows (where the project is developed), Docker Desktop exposes the daemon over TCP on port 2375. The backend connects using `DOCKER_HOST=tcp://host.docker.internal:2375` — the special hostname `host.docker.internal` resolves to the Windows host machine from inside any Docker container.

On Linux in production, the unix socket `/var/run/docker.sock` will be bind-mounted into the backend container instead.

### Two client types

The Docker SDK exposes two APIs:
- **High-level client** (`docker.from_env()`) — works with Python objects like `Container`, `Image`, `Network`. Easier to use for simple operations.
- **Low-level API client** (`client.api`) — gives raw access to every Docker API endpoint. Used for operations that need fine-grained control like streaming stats, creating exec sessions, or attaching to sockets.

Both are used throughout the codebase depending on what's needed.

### Stats normalisation

Docker's raw stats response is complex and requires calculation. CPU percentage is not directly provided — it must be derived:

```
cpu_delta = current_cpu_usage - previous_cpu_usage
system_delta = current_system_cpu - previous_system_cpu
cpu_percent = (cpu_delta / system_delta) * num_cpus * 100
```

Memory usage also requires subtracting the page cache from the raw usage number, since cached memory is reclaimable and shouldn't be counted as actively used.

The `normalise_stats` function in `app/docker/stats.py` handles all of this and returns a clean dictionary with `cpu_pct`, `mem_usage`, `mem_limit`, `mem_pct`, `net_rx`, `net_tx`, `block_read`, `block_write`, and `pids`.

### Container formatting

Docker's inspect response is deeply nested and inconsistent. A formatter function (`app/docker/formatter.py`) flattens this into a clean structure that the frontend can consume. It handles edge cases like missing fields, zero dates (containers that haven't started), and port binding format differences.

Sensitive environment variables are masked before being sent to the frontend. Any env var whose key matches `SECRET`, `KEY`, `TOKEN`, `PASSWORD`, `CREDENTIAL`, or `APIKEY` has its value replaced with `***MASKED***`.

---

## 6. Real-Time Streaming

All real-time data flows over WebSockets rather than HTTP polling. This gives true push-based updates with minimal latency and no unnecessary requests.

### Stats streaming

A WebSocket endpoint `/ws/stats` streams live metrics for all running containers. The logic:

1. Browser connects and the WebSocket is accepted
2. Backend enters a loop: fetch the container list, then for each container call `client.api.stats(id, stream=False)` (single snapshot, not continuous)
3. Each snapshot is normalised and sent to the browser as JSON
4. The loop sleeps 2 seconds and repeats
5. If the WebSocket disconnects, the loop exits

The frontend maintains a dictionary keyed by container ID. Each incoming stats message updates that container's entry. Container cards read from this dictionary to display live sparklines and numbers.

### Log streaming

A WebSocket endpoint `/ws/logs/{container_id}` streams live logs. The browser first sends a configuration message specifying how many tail lines to include and whether to include timestamps. The backend then calls `client.api.logs()` with `stream=True` and `follow=True`, which returns a generator. Each chunk from the generator is decoded and sent to the browser as a JSON message with the log line.

The frontend maintains an array of log lines (capped at 5000). New lines are appended. A "pause" button stops appending without closing the WebSocket, so lines buffer server-side and resume when unpaused.

### Docker events streaming

`/ws/events` streams Docker daemon events in real time. The backend calls `client.api.events(decode=True)` which returns a blocking generator. Each event (container start, stop, die, image pull, etc.) is forwarded to the browser. The frontend uses these to update the notification bell and trigger cache invalidations when containers change state.

---

## 7. Integrated Terminal

The terminal was the most technically complex feature. It required bridging three different I/O models: browser WebSocket (message-based), Docker exec (raw socket), and the pseudo-terminal protocol.

### How it works

**Creating the exec session:**
When the terminal tab opens, the frontend connects to `/ws/terminal/{container_id}`. The backend first detects which shell is available (`bash` or `sh`) by running `command -v bash` inside the container. Then it creates a Docker exec instance with `tty=True`, `stdin=True`, `stdout=True`, `stderr=True`. This is equivalent to `docker exec -it container bash`.

**Bidirectional proxying:**
The exec session returns a raw socket. A dedicated reader thread is started that blocks on `socket.recv()` — when data arrives from the container, it immediately pushes it to an asyncio queue using `loop.call_soon_threadsafe`. A separate asyncio coroutine drains this queue and sends each chunk to the browser via WebSocket. Simultaneously, another coroutine reads from the WebSocket and writes to the Docker socket — this is how keypresses travel from the browser to the container.

**Why a separate thread for reading:**
The initial implementation used `asyncio` and `select()` with a 0.1 second timeout. This introduced artificial latency — every keystroke response was delayed by up to 100ms. By moving the Docker socket read to a blocking thread, the data path becomes: keystroke arrives → asyncio coroutine writes to Docker socket → reader thread unblocks immediately → data pushed to queue → sent to browser. The round-trip is now effectively zero-latency.

**Terminal resize:**
When the browser window resizes, xterm.js fires a resize event with the new column and row count. The frontend sends a JSON message `{"action": "resize", "cols": 120, "rows": 40}`. The backend calls `client.api.exec_resize(exec_id, height=rows, width=cols)` which tells the Docker daemon to update the TTY dimensions, ensuring long lines wrap correctly.

**Host terminal:**
The host terminal (accessible from the Terminal page) uses a different approach. Instead of exec-ing into an existing container, it spins up a temporary `docker:cli` Alpine-based container with `DOCKER_HOST` set to point at the Windows host daemon. This gives the user a shell where they can run real `docker ps`, `docker logs`, `docker stats` commands against their actual Docker environment.

### Frontend terminal (xterm.js)

xterm.js is a full VT100/xterm compatible terminal emulator that runs in the browser. Key configuration decisions:
- `rendererType: 'canvas'` — the canvas renderer is faster than the default DOM renderer for rapid output like log tailing
- `binaryType: 'arraybuffer'` on the WebSocket — avoids Blob-to-ArrayBuffer conversion overhead
- `scrollback: 10000` — retains 10,000 lines of history
- ResizeObserver watches the terminal container DOM element and calls `fitAddon.fit()` when dimensions change, keeping the terminal always filling its container

---

## 8. Container Management

### Create container wizard

The "New Container" flow is an 8-step wizard that builds a complete container configuration:

1. **Image** — search DockerHub live as you type, or pick from locally pulled images. Popular image quick-picks (nginx, postgres, redis, etc.)
2. **Name & Command** — container name (optional), override CMD and entrypoint, restart policy selection
3. **Ports** — add port bindings with host IP, host port, container port, and protocol. Each row is independently editable.
4. **Volumes** — bind mounts or named volumes. Source and destination paths, read/write mode.
5. **Environment** — key/value pairs. Includes a paste area that parses `.env` file format (splits on `=`, skips comments).
6. **Network** — select from existing networks or use default bridge. Shows network driver and subnet.
7. **Resources** — memory limit in MB and CPU limit in cores. Converted to Docker's native units (bytes and nanoCPUs) before sending.
8. **Review** — shows the equivalent `docker run` command so users can learn and verify before creating.

On submission, the wizard builds a single `ContainerCreateRequest` payload. The backend translates this into Docker SDK calls: creates host config with port bindings and volume binds, calls `create_container`, then immediately calls `start` if detach mode is selected.

The workspace label `dv.workspace=WORKSPACE_ID` is automatically added to every container's labels at creation time, so it appears only to members of that workspace.

### Batch actions

The container grid supports multi-select mode. Clicking the checkbox on any card enters selection mode. A batch toolbar appears offering start/stop/restart/remove for all selected containers. The backend processes them in a loop and returns per-container success/failure results, so a partial failure doesn't block the others.

---

## 9. Image Management

### Pull flow

Pulling an image is a long-running operation that can take minutes for large images. The backend uses a non-streaming approach for reliability through nginx: it calls `client.images.pull()` in a thread executor (so it doesn't block the event loop), waits for completion, and returns a simple success/error response. The frontend shows a spinner during the pull and a success/error state after.

A streaming SSE endpoint (`/api/images/pull`) also exists for clients that want layer-by-layer progress, but the simple endpoint is used by default because SSE is prone to nginx buffering issues.

### Delete flow

Image deletion is guarded by a pre-check. Before attempting to delete, the backend:
1. Lists all containers including stopped ones
2. Checks each container's image reference against the requested image ID
3. Returns a list of blocking containers with their names and states

The UI displays this list in a warning panel and automatically enables "Force remove" if any containers are using the image. Force remove instructs Docker to delete the image even if stopped containers reference it — those containers become broken but continue to exist.

Without force, Docker returns a 409 Conflict. With force, the image layers are removed and the containers are left in an inconsistent state.

---

## 10. Network Topology

### Data model

The topology endpoint (`GET /api/networks/topology`) aggregates three types of relationships:
- Which containers are connected to which networks (with their assigned IPs)
- Which containers have port bindings to the host (host port → container port)
- Which containers have volume mounts (named volume → mount path)

This requires iterating all networks and all containers and cross-referencing their configurations.

### D3 force graph

The topology is rendered as a D3 force-directed graph where:
- **Network nodes** are large circles colored by driver type (bridge=blue, overlay=purple, host=amber, macvlan=green)
- **Container nodes** are smaller circles colored by state (green=running, grey=stopped)
- **Edges** connect containers to their networks with directional arrows colored by driver type
- **IP addresses** appear as labels on edges

The graph uses several D3 force simulations simultaneously:
- Link force pulls connected nodes together
- Charge force repels all nodes from each other
- Center force pulls everything toward the middle
- Collision force prevents nodes from overlapping

After 1.8 seconds the simulation stops and the graph auto-fits to the viewport using a zoom transform.

### Interaction

Hovering a node shows a tooltip with full details. Clicking pins a detail panel on the left side showing all connected containers (for a network node) or all networks, port bindings, and volume mounts (for a container node). Nodes can be dragged to reposition. The zoom control buttons call D3's zoom transform directly.

---

## 11. Workspace & Multi-User System

### Data model

Four tables power the workspace system:

- **`users`** — global accounts. No role on the user itself — role is determined by workspace membership.
- **`workspaces`** — isolated environments. Each has a name, URL slug, owner, and Docker host URL.
- **`workspace_members`** — join table between users and workspaces with a role per membership. One user can be in many workspaces with different roles.
- **`invitations`** — pending invites with email, role, secure token, expiry timestamp, and accepted flag.

### Container isolation

When a container is created through the UI, the active workspace ID is attached as a Docker label (`dv.workspace=WORKSPACE_ID`). The frontend reads the active workspace from Zustand and sends it as an `X-Workspace-ID` HTTP header with every request.

The container list endpoint reads this header. If present, it adds a Docker label filter — only containers with `dv.workspace=WORKSPACE_ID` are returned. Containers created outside the UI (e.g. via raw `docker run`) have no workspace label and won't appear in any workspace's container list. This is intentional — they are "unmanaged" containers.

When a workspace admin invites a new member and they join, they immediately see all containers that workspace owns, because those containers already carry the workspace label.

### Workspace switcher

The sidebar shows a dropdown of all workspaces the current user belongs to. Switching workspace updates `activeWorkspaceId` in Zustand. Because the axios interceptor reads this value on every request, all subsequent API calls immediately use the new workspace context. TanStack Query's cache is keyed by workspace ID, so switching workspace shows that workspace's cached data (or fetches fresh data if not cached).

---

## 12. Email Invitation System

### Invite flow

1. Workspace admin enters an email address and selects a role in the Invitations tab
2. Backend generates a cryptographically secure random 32-byte URL-safe token
3. An `Invitation` record is saved with the token, workspace ID, email, role, 7-day expiry, and `accepted=False`
4. An email is sent in the background (FastAPI `BackgroundTasks`) so the API responds immediately without waiting for SMTP
5. The invite link `{APP_URL}/join/{token}` is returned to the frontend and auto-copied to clipboard

### Email sending

The `EmailService` class reads SMTP configuration from environment variables. If `SMTP_HOST`, `SMTP_USER`, and `SMTP_PASS` are all set, it opens an SMTP connection with STARTTLS, authenticates, and sends an HTML email containing the invite link, workspace name, inviter's name, and assigned role.

If SMTP is not configured, it falls back gracefully — it prints the invite details to the backend logs and returns `email_sent: false` in the API response. The UI detects this and shows the invite link for manual sharing instead.

Gmail is the recommended SMTP provider. Gmail requires an App Password (a 16-character code generated from Google Account settings) rather than the actual account password. This is a Google security requirement for third-party apps.

### Accept flow

The recipient visits `/join/{token}`. The page checks if they are logged in:
- If not logged in: shows a "Sign in" and "Register" button, saves the token to localStorage, and redirects to login
- After login, the app detects the pending token in localStorage, clears it, and redirects to `/join/{token}`
- The page calls `POST /api/workspaces/invite/{token}/accept`
- Backend validates the token (exists, not expired, not already accepted), creates a `WorkspaceMember` record, and marks the invitation as accepted
- The user's workspace list is refreshed and they are redirected to the containers page now seeing the workspace

---

## 13. Frontend Architecture

### State management

Three Zustand stores:

**authStore** — token, user object, active workspace ID. Persisted to localStorage so login survives page refresh. Provides `login()`, `logout()`, `setActiveWorkspace()`, `getActiveWorkspace()`, `getActiveRole()`, and `refreshMe()` actions.

**uiStore** — sidebar collapsed state, notification list. Persisted so sidebar state survives refresh.

**The axios interceptor** is where auth and workspace context are injected. On every request it reads both the JWT token and active workspace ID from localStorage and adds them as headers. On 401 responses it clears localStorage and redirects to login. This means the store doesn't need to manually set headers anywhere — it's always automatic.

### Data fetching

TanStack Query manages all server state. Each resource type has a custom hook:
- `useContainers()` — polls every 8 seconds
- `useContainer(id)` — polls every 5 seconds when on a container detail page
- `useImages()` — polls every 30 seconds
- `useNetworks()` — polls every 15 seconds

Mutations (start, stop, create, delete) invalidate the relevant query cache on success, triggering a background refetch. This keeps the UI consistent without manual state management.

### WebSocket hooks

Custom React hooks manage WebSocket lifecycle:
- `useStatsStream()` — maintains a dictionary of container stats, updated on each WebSocket message
- `useLogStream(containerId)` — maintains an array of log lines with a cap of 5000
- `useEventStream()` — maintains an array of Docker events, also pushes critical events (die, kill) to the notification store

Each hook opens the WebSocket on mount and closes it on unmount. Reconnection is not automatic — if the connection drops, the user sees a "Disconnected" indicator.

### Routing

React Router v6 with nested routes. A `PrivateRoute` wrapper checks `isAuthenticated` from the auth store. If false, redirects to `/login`. The `/join/:token` route is public — it can be visited without being logged in (it shows a register/login prompt if not authenticated).

---

## 14. Problems & Solutions

### Windows Docker Socket
**Problem:** Backend runs in a Linux container. On Windows, Docker uses a named pipe (`npipe://`). The Docker SDK on Linux cannot speak the named pipe protocol.

**Solution:** Enable Docker Desktop → Settings → General → "Expose daemon on tcp://localhost:2375". Set `DOCKER_HOST=tcp://host.docker.internal:2375`. The backend connects to the daemon over HTTP through `host.docker.internal`, the special hostname that resolves to the Windows host from inside any container.

### Terminal Latency (100ms+ delay)
**Problem:** Every keystroke had noticeable lag. Root cause: the read loop used `select()` with a 0.1 second timeout. Even when data was available immediately, the code waited up to 100ms before checking.

**Solution:** Move Docker socket reading to a dedicated OS thread with blocking I/O. The thread calls `socket.recv()` which blocks the thread until data arrives — zero artificial delay. Data is handed back to the async event loop via `call_soon_threadsafe`. This is the correct pattern for bridging blocking I/O with asyncio.

### Auth Token Lost on Page Refresh
**Problem:** Token was stored in Zustand state and in localStorage, but axios headers were only set during the login action. After a page refresh, Zustand rehydrated the token from localStorage but never re-set the axios header, causing all API calls to be unauthenticated.

**Solution:** Move token injection from the login action to an axios request interceptor. The interceptor runs on every request and reads the token fresh from localStorage each time. This way the header is always set regardless of how the page was loaded.

### Image Delete Conflict
**Problem:** Clicking delete on an image used by stopped containers returned a generic 409 error with no useful information.

**Solution:** Before deleting, query all containers (including stopped) and check which ones reference the image. Return this list in the API response. The UI shows the blocking containers by name and automatically enables "Force remove". The error message in case of failure also provides a "Try with force" shortcut.

### bcrypt on Python 3.12
**Problem:** `passlib`'s bcrypt backend was incompatible with Python 3.12 and raised a `ValueError` when hashing passwords.

**Solution:** Install `bcrypt==4.0.1` directly alongside passlib. This version has the correct compatibility shims for Python 3.12's changed C extension interface.

### Port 80 and 3000 Conflicts on Windows
**Problem:** Another nginx instance was running on port 80 on the Windows host. Port 3000 was taken by a previous process.

**Solution:** Changed nginx to bind on `8080:80` instead. Removed the frontend port exposure entirely — the frontend Vite dev server is only accessible internally through nginx, not directly from the host. Killed the conflicting process using `netstat -ano` to find the PID then `taskkill /PID`.

### Docker Desktop Crashing / Stopping
**Problem:** Docker Desktop's Linux engine would stop after a few minutes, disconnecting everything. Required a manual restart every session.

**Solution:** Created `~/.wslconfig` with `memory=4GB` and `processors=2` to prevent WSL2 from consuming all available RAM. Enabled "Start Docker Desktop when you sign in" in Docker Desktop settings. Also registered a Windows Task Scheduler entry to auto-launch Docker Desktop at login.

### DB Column Mismatch After Model Change
**Problem:** Switched from a `role` column (enum: admin/operator/viewer) to `is_platform_admin` (boolean). SQLAlchemy's `create_all` creates missing tables but does not alter existing columns. The old `role` column had a `NOT NULL` constraint, causing every INSERT to fail.

**Solution:** Manually ran `ALTER TABLE` statements via `psql` inside the postgres container: dropped the NOT NULL constraint on `role`, set a default, and added the new `is_platform_admin` boolean column. Also ran an `UPDATE` to set the existing admin user's flag to `TRUE`.

### SSE Buffering Through Nginx
**Problem:** Server-Sent Events for image pull progress were buffered by nginx. The entire pull would complete and then all events would arrive at once, giving no live progress feedback.

**Solution:** Added `X-Accel-Buffering: no` response header to SSE responses. This header instructs nginx to disable output buffering for that response. Also created a simpler `/pull/simple` endpoint that just awaits the pull and returns success/error — more reliable for UIs that don't need layer-by-layer progress.

### Workspace Container Isolation
**Problem:** All users could see all containers regardless of which workspace they belonged to. Workspaces were only permission groups with no actual data isolation.

**Solution:** At container creation time, attach a Docker label `dv.workspace=WORKSPACE_ID`. At list time, if the request includes an `X-Workspace-ID` header, add a Docker label filter so only containers with that label are returned. The axios interceptor automatically includes the active workspace ID in every request header, so the filtering happens transparently.

### Network Topology Showing Only Network Nodes
**Problem:** The D3 graph showed network circles but no container nodes. The workspace label filter on the containers endpoint was filtering out all containers because they didn't have the label.

**Solution:** The topology endpoint was rewritten to bypass the workspace filter (since it needs to show all containers connected to all networks to build an accurate graph). Container nodes are added for each container found in any network's container list, cross-referenced with the full container inspect data for state, image, and port information.

### Users Tab Showing All Platform Users
**Problem:** Settings → Users showed every registered user on the entire platform — a privacy and scope problem. An operator in one workspace could see users from completely unrelated workspaces.

**Solution:** Replaced the `/api/users` (platform-wide) query with `/api/workspaces/{id}/members` (workspace-scoped). The Users tab now shows only the members of the currently active workspace. Role changes and removals operate on the workspace membership, not the global user record.

---

## 15. Current State

The application is fully functional locally. All features are working:

- Sign up and workspace creation
- Container CRUD with real-time stats, logs, and terminal
- Image pull, delete with conflict detection
- Volume and network management
- D3 network topology
- Multi-workspace with role-based access
- Email invitations via Gmail SMTP
- Invite link flow for non-SMTP environments

### Running locally

```
docker compose up -d
```

Access at **http://localhost:8080**

Five containers run:
- `dockervision-backend-1` — FastAPI on port 8000
- `dockervision-frontend-1` — Vite dev server (internal only)
- `dockervision-nginx-1` — Nginx on port 8080
- `dockervision-postgres-1` — PostgreSQL on port 5432
- `dockervision-redis-1` — Redis on port 6379

### Environment variables (backend)

```
DATABASE_URL      PostgreSQL connection string
REDIS_URL         Redis connection string
JWT_SECRET        Random 64-char string for signing tokens
DOCKER_HOST       tcp://host.docker.internal:2375 (Windows)
SMTP_HOST         smtp.gmail.com
SMTP_PORT         587
SMTP_USER         Gmail address
SMTP_PASS         16-char Gmail App Password (no spaces)
SMTP_FROM         Same Gmail address
APP_URL           http://localhost:8080
```

---

## 16. Planned AWS Deployment

### Why AWS

The application needs a persistent server that is always on, accessible from the internet, and can run Docker containers. AWS EC2 provides a virtual machine we fully control.

### Why EC2 and not Fargate

AWS Fargate runs containers without giving access to the underlying host. Our backend needs to connect to a Docker daemon to manage containers — on Fargate there is no Docker daemon to connect to. EC2 gives us a real Linux machine where we can install Docker and mount the socket.

### Target architecture

```
Internet
    ↓
ALB (Application Load Balancer — HTTPS port 443)
    ├── /api, /auth, /ws, /health  →  EC2 port 8000 (FastAPI)
    └── /                          →  EC2 port 80   (Nginx serving React build)
    ↓
EC2 t3.medium (Ubuntu 22.04)
├── Docker daemon (unix socket)
├── FastAPI backend container
└── Nginx serving static React files

Private subnet (not internet-accessible):
├── RDS PostgreSQL t3.micro
└── ElastiCache Redis t3.micro

S3 bucket → React production build storage
CloudFront CDN → serves React assets globally
ACM → free SSL/TLS certificate
```

### Key differences from local dev

| Aspect | Local | Production |
|---|---|---|
| Docker connection | TCP port 2375 | Unix socket mount |
| Frontend | Vite dev server | Static build in Nginx |
| Database | Docker container | Managed RDS |
| Redis | Docker container | Managed ElastiCache |
| SSL | None | ACM certificate on ALB |
| Secrets | docker-compose.yml | AWS Secrets Manager |

### Deployment scripts (already written)

Three shell scripts automate the full deployment from a machine with AWS CLI configured:

**`deploy.sh`** — creates all AWS infrastructure:
- VPC with public and private subnets across two availability zones
- Internet gateway and route tables
- Security groups (ALB accepts 80/443 from internet, EC2 accepts from ALB only, RDS/Redis accept from EC2 only)
- EC2 instance with user-data bootstrap script (installs Docker, Node, Nginx, AWS CLI)
- RDS PostgreSQL with automated backups
- ElastiCache Redis
- S3 bucket for frontend assets
- ALB with target groups and path-based routing rules
- Saves all endpoints and secrets to `~/dockervision-deploy.env`

**`setup-ec2.sh`** — deploys the application:
- Waits for EC2 bootstrap to complete
- Copies backend code to EC2 via SCP
- Writes production `.env` with RDS and Redis endpoints
- Builds Docker image and starts backend container
- Runs database migrations
- Seeds admin user
- Configures Nginx as reverse proxy
- Builds React frontend with production settings
- Uploads static files to EC2 and S3

**`update-app.sh`** — for future code updates:
- Copies updated backend code
- Rebuilds Docker image in place
- Rebuilds and reuploads frontend
- Zero downtime for read operations

### Estimated monthly cost

| Resource | Spec | Cost |
|---|---|---|
| EC2 | t3.medium (2 vCPU, 4GB RAM) | ~$30 |
| RDS | t3.micro PostgreSQL | ~$15 |
| ElastiCache | t3.micro Redis | ~$12 |
| ALB | Per hour + LCU | ~$18 |
| S3 + CloudFront | Low traffic | ~$2 |
| **Total** | | **~$77/month** |

---

## 17. Whats Next

### After deployment
- [ ] HTTPS with custom domain via Route53 and ACM
- [ ] GitHub Actions CI/CD — auto deploy on push to main

### Features
- [ ] **Docker Swarm UI** — manage services, nodes, secrets, rolling updates
- [ ] **AI log analysis** — send crash logs to Claude API for root cause analysis with suggested fix
- [ ] **Alert engine** — background task evaluates CPU/memory thresholds, fires email or webhook notifications
- [ ] **Multi-host** — connect to remote Docker daemons per workspace (each workspace can have its own server)
- [ ] **Image build UI** — Monaco editor for Dockerfile, build args, multi-stage target selection, streaming build output
- [ ] **Volume file browser** — browse volume contents by spinning up a temporary Alpine container with the volume mounted
- [ ] **Audit log per workspace** — filter audit events by workspace, export as CSV
- [ ] **Container resource live update** — change memory/CPU limits without restarting the container

---

*Status: Local development complete — deployment pending*
*Built: March 2026*
*Stack: React 18 · FastAPI · Docker SDK · PostgreSQL · Redis · Nginx · Docker Compose*