import json
import httpx
import os
from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel
from typing import Optional, List
from app.dependencies import get_current_user
from app.models.user import User

router = APIRouter()

GROQ_API_KEY = os.environ.get("GROQ_API_KEY", "")
GROQ_URL = "https://api.groq.com/openai/v1/chat/completions"
GROQ_MODEL = "llama-3.3-70b-versatile"
DOCKER_SERVICE_URL = os.environ.get("DOCKER_SERVICE_URL", "http://docker-service:8000")


# ── Pydantic models ───────────────────────────────────────────────────────
class Message(BaseModel):
    role: str
    content: str


class ChatRequest(BaseModel):
    message: str
    history: Optional[List[Message]] = []
    workspace_id: Optional[str] = None


# ── Helpers ───────────────────────────────────────────────────────────────
def fmt_bytes(b) -> str:
    try:
        b = int(b or 0)
    except Exception:
        return "0 B"
    if b == 0:
        return "0 B"
    for unit in ["B", "KB", "MB", "GB", "TB"]:
        if abs(b) < 1024:
            return f"{b:.1f} {unit}"
        b /= 1024
    return f"{b:.1f} PB"


def safe_get(obj, *keys, default=None):
    """Safely navigate nested dicts/strings."""
    for key in keys:
        if isinstance(obj, dict):
            obj = obj.get(key, default)
        else:
            return default
    return obj if obj is not None else default


async def resolve_container(name_or_id: str, headers: dict) -> Optional[str]:
    """Find container full_id from name or partial ID."""
    try:
        async with httpx.AsyncClient(timeout=15) as client:
            r = await client.get(f"{DOCKER_SERVICE_URL}/api/containers", headers=headers)
            if r.status_code != 200:
                return None
            containers = r.json()
            if not isinstance(containers, list):
                return None
            name_or_id_lower = name_or_id.lower().strip()
            for c in containers:
                if not isinstance(c, dict):
                    continue
                cname = str(c.get("name", "")).lstrip("/").lower()
                cid = str(c.get("id", ""))
                full_id = str(c.get("full_id", ""))
                if (name_or_id_lower == cname or
                        name_or_id_lower == cid or
                        name_or_id_lower == full_id or
                        cname.startswith(name_or_id_lower) or
                        full_id.startswith(name_or_id_lower) or
                        cid.startswith(name_or_id_lower)):
                    return full_id or cid
    except Exception:
        pass
    return None


def container_status_icon(status: str) -> str:
    s = str(status).lower()
    if s == "running":
        return "🟢"
    elif s in ["exited", "dead", "stopped"]:
        return "🔴"
    elif s == "paused":
        return "🟡"
    return "⚪"


# ── Tool definitions (OpenAI / Groq format) ───────────────────────────────
TOOLS = [
    {
        "type": "function",
        "function": {
            "name": "list_containers",
            "description": "List all Docker containers in the user workspace. Shows name, status, image, ports.",
            "parameters": {
                "type": "object",
                "properties": {
                    "status_filter": {
                        "type": "string",
                        "description": "Optional filter: running, stopped, exited, paused. Omit for all."
                    }
                }
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "get_container_detail",
            "description": "Get detailed info about a specific container: status, image, ports, env vars, volumes, network, uptime.",
            "parameters": {
                "type": "object",
                "properties": {
                    "container_name": {"type": "string", "description": "Container name or ID"}
                },
                "required": ["container_name"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "get_container_logs",
            "description": "Get recent log output from a container. Use for debugging errors or checking output.",
            "parameters": {
                "type": "object",
                "properties": {
                    "container_name": {"type": "string", "description": "Container name or ID"},
                    "tail": {"type": "integer", "description": "Number of lines. Default 50, max 200"}
                },
                "required": ["container_name"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "get_container_stats",
            "description": "Get real-time CPU%, memory usage, network I/O for a running container.",
            "parameters": {
                "type": "object",
                "properties": {
                    "container_name": {"type": "string", "description": "Container name or ID"}
                },
                "required": ["container_name"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "start_container",
            "description": "Start a stopped or created container.",
            "parameters": {
                "type": "object",
                "properties": {
                    "container_name": {"type": "string", "description": "Container name or ID"}
                },
                "required": ["container_name"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "stop_container",
            "description": "Stop a running container gracefully.",
            "parameters": {
                "type": "object",
                "properties": {
                    "container_name": {"type": "string", "description": "Container name or ID"}
                },
                "required": ["container_name"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "restart_container",
            "description": "Restart a container (stop then start).",
            "parameters": {
                "type": "object",
                "properties": {
                    "container_name": {"type": "string", "description": "Container name or ID"}
                },
                "required": ["container_name"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "remove_container",
            "description": "DANGEROUS: Permanently delete a container. ALWAYS ask for user confirmation before calling this tool.",
            "parameters": {
                "type": "object",
                "properties": {
                    "container_name": {"type": "string", "description": "Container name or ID"},
                    "force": {"type": "boolean", "description": "Force remove even if running. Default false"}
                },
                "required": ["container_name"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "create_container",
            "description": "Create and start a new Docker container from an image.",
            "parameters": {
                "type": "object",
                "properties": {
                    "image": {"type": "string", "description": "Docker image e.g. nginx:latest, postgres:16, redis:alpine"},
                    "name": {"type": "string", "description": "Container name. Optional, Docker will auto-assign if not given."},
                    "ports": {"type": "string", "description": "Port mappings comma-separated e.g. 8080:80 or 8080:80,443:443"},
                    "env_vars": {"type": "string", "description": "Environment variables comma-separated e.g. POSTGRES_PASSWORD=secret,POSTGRES_DB=mydb"},
                    "restart_policy": {"type": "string", "description": "Restart policy: no, always, unless-stopped, on-failure. Default: unless-stopped"},
                    "memory_mb": {"type": "integer", "description": "Memory limit in MB. e.g. 512 for 512MB. Leave unset for no limit."}
                },
                "required": ["image"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "list_images",
            "description": "List all Docker images available in the workspace with their tags and sizes.",
            "parameters": {"type": "object", "properties": {}}
        }
    },
    {
        "type": "function",
        "function": {
            "name": "pull_image",
            "description": "Pull/download a Docker image from DockerHub. This may take 1-3 minutes for large images.",
            "parameters": {
                "type": "object",
                "properties": {
                    "image": {"type": "string", "description": "Image name e.g. nginx, postgres:16, redis:alpine, ubuntu:22.04"},
                    "tag": {"type": "string", "description": "Image tag. Default: latest"}
                },
                "required": ["image"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "remove_image",
            "description": "DANGEROUS: Permanently delete a Docker image. ALWAYS ask user to confirm before calling.",
            "parameters": {
                "type": "object",
                "properties": {
                    "image_tag": {"type": "string", "description": "Image tag e.g. nginx:latest or image ID"},
                    "force": {"type": "boolean", "description": "Force remove even if containers use it. Default false"}
                },
                "required": ["image_tag"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "list_volumes",
            "description": "List all Docker volumes in the workspace.",
            "parameters": {"type": "object", "properties": {}}
        }
    },
    {
        "type": "function",
        "function": {
            "name": "list_networks",
            "description": "List all Docker networks in the workspace.",
            "parameters": {"type": "object", "properties": {}}
        }
    },
    {
        "type": "function",
        "function": {
            "name": "get_system_info",
            "description": "Get Docker system information: total containers, images, memory, CPU count, Docker version, OS.",
            "parameters": {"type": "object", "properties": {}}
        }
    },
    {
        "type": "function",
        "function": {
            "name": "get_disk_usage",
            "description": "Get Docker disk space usage breakdown: how much space images, containers, volumes, and build cache are using.",
            "parameters": {"type": "object", "properties": {}}
        }
    }
]


# ── Tool executor ─────────────────────────────────────────────────────────
async def execute_tool(name: str, args: dict, token: str, workspace_id: str) -> str:
    # Always ensure args is a dict
    if args is None:
        args = {}

    headers = {
        "Authorization": f"Bearer {token}",
        "X-Workspace-ID": workspace_id,
        "Content-Type": "application/json",
    }

    try:
        async with httpx.AsyncClient(timeout=90) as client:

            # ── list_containers ──────────────────────────────────────────
            if name == "list_containers":
                r = await client.get(
                    f"{DOCKER_SERVICE_URL}/api/containers",
                    headers=headers
                )
                if r.status_code != 200:
                    return f"Failed to list containers (HTTP {r.status_code}): {r.text}"

                containers = r.json()
                if not isinstance(containers, list):
                    return "Unexpected response from Docker service."
                if not containers:
                    return "No containers found in your workspace. Use 'create container' to add one."

                # Apply status filter if given
                sf = str(args.get("status_filter") or "all").lower()
                if sf not in ("all", ""):
                    containers = [
                        c for c in containers
                        if isinstance(c, dict) and sf in str(c.get("status", "")).lower()
                    ]

                lines = []
                for c in containers:
                    if not isinstance(c, dict):
                        continue
                    cname = str(c.get("name", "")).lstrip("/")
                    status = str(c.get("status", "unknown"))
                    image = str(c.get("image", "unknown"))
                    cid = str(c.get("id", ""))[:12]
                    ports = c.get("ports", [])
                    port_str = ""
                    if ports and isinstance(ports, list):
                        port_str = " | Ports: " + ", ".join(
                            f"{p.get('host_port')}→{p.get('container_port')}"
                            for p in ports if isinstance(p, dict) and p.get('host_port')
                        )
                    icon = container_status_icon(status)
                    lines.append(f"{icon} **{cname}** ({cid})\n   Image: `{image}` | Status: {status}{port_str}")

                return f"Found **{len(containers)}** container(s):\n\n" + "\n\n".join(lines)

            # ── get_container_detail ─────────────────────────────────────
            elif name == "get_container_detail":
                cid = await resolve_container(args.get("container_name", ""), headers)
                if not cid:
                    return f"Container '{args.get('container_name')}' not found. Use list_containers to see available containers."
                r = await client.get(
                    f"{DOCKER_SERVICE_URL}/api/containers/{cid}/inspect",
                    headers=headers
                )
                if r.status_code != 200:
                    return f"Could not inspect container: {r.text}"
                raw = r.json()

                state = raw.get("State", {}) or {}
                config = raw.get("Config", {}) or {}
                hc = raw.get("HostConfig", {}) or {}
                nets = raw.get("NetworkSettings", {}).get("Networks", {}) or {}
                mounts = raw.get("Mounts", []) or []

                name_ = str(raw.get("Name", "")).lstrip("/")
                status = state.get("Status", "unknown")
                image = config.get("Image", "unknown")
                started = state.get("StartedAt", "")[:19].replace("T", " ")
                restart = (hc.get("RestartPolicy") or {}).get("Name", "no")

                # Ports
                pb = hc.get("PortBindings") or {}
                port_lines = []
                for cp, binds in pb.items():
                    if binds:
                        for b in (binds or []):
                            port_lines.append(f"  {b.get('HostPort')} → {cp}")

                # Networks
                net_lines = [
                    f"  {n}: {info.get('IPAddress', 'no IP')}"
                    for n, info in nets.items()
                ]

                # Mounts
                mount_lines = [
                    f"  {m.get('Source', '?')} → {m.get('Destination', '?')} ({m.get('Mode', 'rw')})"
                    for m in mounts
                ]

                # Env (masked)
                env_raw = config.get("Env") or []
                sensitive = {"SECRET", "KEY", "TOKEN", "PASSWORD", "PASS", "APIKEY"}
                env_lines = []
                for e in env_raw[:10]:
                    if "=" in str(e):
                        k, v = str(e).split("=", 1)
                        if any(s in k.upper() for s in sensitive):
                            env_lines.append(f"  {k}=***")
                        else:
                            env_lines.append(f"  {k}={v}")

                icon = container_status_icon(status)
                result = [
                    f"{icon} **{name_}** — {status}",
                    f"• **Image:** `{image}`",
                    f"• **Started:** {started}",
                    f"• **Restart policy:** {restart}",
                ]
                if port_lines:
                    result.append("• **Ports:**\n" + "\n".join(port_lines))
                else:
                    result.append("• **Ports:** none")
                if net_lines:
                    result.append("• **Networks:**\n" + "\n".join(net_lines))
                if mount_lines:
                    result.append("• **Volumes:**\n" + "\n".join(mount_lines))
                if env_lines:
                    result.append("• **Environment (first 10):**\n" + "\n".join(env_lines))

                return "\n".join(result)

            # ── get_container_logs ───────────────────────────────────────
            elif name == "get_container_logs":
                cname = args.get("container_name", "")
                cid = await resolve_container(cname, headers)
                if not cid:
                    return f"Container '{cname}' not found."
                tail = min(int(args.get("tail") or 50), 200)
                r = await client.get(
                    f"{DOCKER_SERVICE_URL}/api/containers/{cid}/logs?tail={tail}",
                    headers=headers
                )
                if r.status_code != 200:
                    return f"Could not fetch logs: {r.text}"
                logs = str(r.json().get("logs", "")).strip()
                if not logs:
                    return f"No logs found for '{cname}'. The container may not have produced any output."
                if len(logs) > 3000:
                    logs = "[... earlier lines truncated ...]\n" + logs[-3000:]
                return f"Last {tail} lines from **{cname}**:\n```\n{logs}\n```"

            # ── get_container_stats ──────────────────────────────────────
            elif name == "get_container_stats":
                cname = args.get("container_name", "")
                cid = await resolve_container(cname, headers)
                if not cid:
                    return f"Container '{cname}' not found."
                r = await client.get(
                    f"{DOCKER_SERVICE_URL}/api/containers/{cid}/stats",
                    headers=headers
                )
                if r.status_code != 200:
                    return f"Could not get stats. Is the container running? Error: {r.text}"
                s = r.json()
                if not isinstance(s, dict):
                    return "Could not parse stats response."
                cpu = float(s.get("cpu_pct") or 0)
                mem_used = fmt_bytes(s.get("mem_usage") or 0)
                mem_limit = fmt_bytes(s.get("mem_limit") or 0)
                mem_pct = float(s.get("mem_pct") or 0)
                net_rx = fmt_bytes(s.get("net_rx") or 0)
                net_tx = fmt_bytes(s.get("net_tx") or 0)
                pids = int(s.get("pids") or 0)
                cpu_filled = min(int(cpu / 5), 20)
                mem_filled = min(int(mem_pct / 5), 20)
                cpu_bar = "█" * cpu_filled + "░" * (20 - cpu_filled)
                mem_bar = "█" * mem_filled + "░" * (20 - mem_filled)
                return (
                    f"📊 **Stats for {cname}:**\n\n"
                    f"```\n"
                    f"CPU:    [{cpu_bar}] {cpu:.1f}%\n"
                    f"Memory: [{mem_bar}] {mem_pct:.1f}%\n"
                    f"        {mem_used} used / {mem_limit} limit\n"
                    f"Net:    ↓ {net_rx}  ↑ {net_tx}\n"
                    f"PIDs:   {pids}\n"
                    f"```"
                )

            # ── start_container ──────────────────────────────────────────
            elif name == "start_container":
                cname = args.get("container_name", "")
                cid = await resolve_container(cname, headers)
                if not cid:
                    return f"Container '{cname}' not found. Use list_containers to see available containers."
                r = await client.post(
                    f"{DOCKER_SERVICE_URL}/api/containers/{cid}/start",
                    headers=headers
                )
                if r.status_code == 200:
                    return f"✅ Container **{cname}** started successfully.\n\n⚠️ AI can make mistakes — verify in the UI."
                return f"❌ Failed to start '{cname}': {r.json().get('detail', r.text)}"

            # ── stop_container ───────────────────────────────────────────
            elif name == "stop_container":
                cname = args.get("container_name", "")
                cid = await resolve_container(cname, headers)
                if not cid:
                    return f"Container '{cname}' not found."
                r = await client.post(
                    f"{DOCKER_SERVICE_URL}/api/containers/{cid}/stop",
                    headers=headers
                )
                if r.status_code == 200:
                    return f"✅ Container **{cname}** stopped.\n\n⚠️ AI can make mistakes — verify in the UI."
                return f"❌ Failed to stop '{cname}': {r.json().get('detail', r.text)}"

            # ── restart_container ────────────────────────────────────────
            elif name == "restart_container":
                cname = args.get("container_name", "")
                cid = await resolve_container(cname, headers)
                if not cid:
                    return f"Container '{cname}' not found."
                r = await client.post(
                    f"{DOCKER_SERVICE_URL}/api/containers/{cid}/restart",
                    headers=headers
                )
                if r.status_code == 200:
                    return f"✅ Container **{cname}** restarted.\n\n⚠️ AI can make mistakes — verify in the UI."
                return f"❌ Failed to restart '{cname}': {r.json().get('detail', r.text)}"

            # ── remove_container ─────────────────────────────────────────
            elif name == "remove_container":
                cname = args.get("container_name", "")
                cid = await resolve_container(cname, headers)
                if not cid:
                    return f"Container '{cname}' not found."
                force = bool(args.get("force", False))
                r = await client.delete(
                    f"{DOCKER_SERVICE_URL}/api/containers/{cid}?force={str(force).lower()}",
                    headers=headers
                )
                if r.status_code == 200:
                    return f"✅ Container **{cname}** has been permanently removed.\n\n⚠️ This action cannot be undone."
                return f"❌ Failed to remove '{cname}': {r.json().get('detail', r.text)}"

            # ── create_container ─────────────────────────────────────────
            elif name == "create_container":
                image = str(args.get("image", "")).strip()
                if not image:
                    return "❌ No image specified. Please provide an image name."

                # Parse ports
                ports = []
                ports_str = str(args.get("ports") or "")
                if ports_str:
                    for mapping in ports_str.split(","):
                        mapping = mapping.strip()
                        if ":" in mapping:
                            parts = mapping.split(":", 1)
                            hp = parts[0].strip()
                            cp = parts[1].strip().split("/")[0]
                            if hp and cp:
                                ports.append({
                                    "host_port": hp,
                                    "container_port": cp,
                                    "protocol": "tcp",
                                    "host_ip": ""
                                })

                # Parse env vars
                env_list = []
                env_str = str(args.get("env_vars") or "")
                if env_str:
                    for e in env_str.split(","):
                        e = e.strip()
                        if "=" in e:
                            env_list.append(e)

                # Memory
                mem = args.get("memory_mb")
                resources = {}
                if mem:
                    try:
                        resources["memory"] = int(mem) * 1024 * 1024
                    except Exception:
                        pass

                body = {
                    "image": image,
                    "name": str(args.get("name") or ""),
                    "ports": ports,
                    "volumes": [],
                    "env": env_list,
                    "labels": {},
                    "restart_policy": {
                        "name": str(args.get("restart_policy") or "unless-stopped"),
                        "maximum_retry_count": 0
                    },
                    "resources": resources,
                    "command": None,
                    "entrypoint": None,
                    "hostname": "",
                    "detach": True,
                }

                r = await client.post(
                    f"{DOCKER_SERVICE_URL}/api/containers/create",
                    headers=headers,
                    json=body,
                    timeout=60
                )
                if r.status_code == 200:
                    result = r.json()
                    port_info = ", ".join(
                        [f"{p['host_port']}→{p['container_port']}" for p in ports]
                    ) if ports else "none"
                    env_info = f"{len(env_list)} variable(s) set" if env_list else "none"
                    return (
                        f"✅ **Container created and started!**\n\n"
                        f"• **Container ID:** `{result.get('id')}`\n"
                        f"• **Image:** `{image}`\n"
                        f"• **Name:** {args.get('name') or '(auto-assigned)'}\n"
                        f"• **Ports:** {port_info}\n"
                        f"• **Environment:** {env_info}\n"
                        f"• **Memory limit:** {args.get('memory_mb') or 'unlimited'} MB\n"
                        f"• **Restart policy:** {args.get('restart_policy') or 'unless-stopped'}\n\n"
                        f"⚠️ AI can make mistakes — verify the container is running correctly in the UI."
                    )
                err = r.text
                try:
                    err = r.json().get("detail", r.text)
                except Exception:
                    pass
                return f"❌ Failed to create container:\n```\n{err}\n```"

            # ── list_images ──────────────────────────────────────────────
            elif name == "list_images":
                r = await client.get(f"{DOCKER_SERVICE_URL}/api/images", headers=headers)
                if r.status_code != 200:
                    return f"Failed to list images: {r.text}"
                images = r.json()
                if not isinstance(images, list) or not images:
                    return "No images found in your workspace. Use pull_image to download one."
                lines = []
                for img in images:
                    if not isinstance(img, dict):
                        continue
                    tags = img.get("tags") or ["<untagged>"]
                    if isinstance(tags, list):
                        tag_str = ", ".join(str(t) for t in tags)
                    else:
                        tag_str = str(tags)
                    size = fmt_bytes(img.get("size") or 0)
                    lines.append(f"• `{tag_str}` — {size}")
                return f"Found **{len(images)}** image(s):\n\n" + "\n".join(lines)

            # ── pull_image ───────────────────────────────────────────────
            elif name == "pull_image":
                image = str(args.get("image") or "").strip()
                if not image:
                    return "❌ No image name provided."
                tag = str(args.get("tag") or "latest").strip()
                if ":" not in image:
                    full_image = f"{image}:{tag}"
                    img_name, img_tag = image, tag
                else:
                    full_image = image
                    img_name, img_tag = image.rsplit(":", 1)

                body = {"image": img_name, "tag": img_tag, "platform": ""}
                r = await client.post(
                    f"{DOCKER_SERVICE_URL}/api/images/pull/simple",
                    headers=headers,
                    json=body,
                    timeout=180
                )
                if r.status_code == 200:
                    return (
                        f"✅ Image **`{full_image}`** pulled successfully and added to your workspace.\n\n"
                        f"You can now create a container from it."
                    )
                err = r.text
                try:
                    err = r.json().get("detail", r.text)
                except Exception:
                    pass
                return f"❌ Failed to pull `{full_image}`: {err}"

            # ── remove_image ─────────────────────────────────────────────
            elif name == "remove_image":
                tag = str(args.get("image_tag") or "").strip()
                if not tag:
                    return "❌ No image tag provided."
                force = bool(args.get("force", False))
                # Find image ID
                r = await client.get(f"{DOCKER_SERVICE_URL}/api/images", headers=headers)
                images = r.json() if r.status_code == 200 else []
                image_id = None
                for img in (images if isinstance(images, list) else []):
                    if not isinstance(img, dict):
                        continue
                    img_tags = img.get("tags") or []
                    if tag in img_tags or tag == img.get("id") or tag == img.get("full_id"):
                        image_id = img.get("full_id") or img.get("id")
                        break
                if not image_id:
                    return f"Image `{tag}` not found in your workspace."
                r = await client.delete(
                    f"{DOCKER_SERVICE_URL}/api/images/{image_id}?force={str(force).lower()}",
                    headers=headers
                )
                if r.status_code == 200:
                    return f"✅ Image **`{tag}`** has been permanently removed.\n\n⚠️ This action cannot be undone."
                return f"❌ Failed to remove image: {r.json().get('detail', r.text)}"

            # ── list_volumes ─────────────────────────────────────────────
            elif name == "list_volumes":
                r = await client.get(f"{DOCKER_SERVICE_URL}/api/volumes", headers=headers)
                volumes = r.json() if r.status_code == 200 else []
                if not isinstance(volumes, list) or not volumes:
                    return "No volumes found in your workspace."
                lines = [
                    f"• **{v.get('name')}** (driver: {v.get('driver', 'local')}, scope: {v.get('scope', 'local')})"
                    for v in volumes if isinstance(v, dict)
                ]
                return f"Found **{len(volumes)}** volume(s):\n\n" + "\n".join(lines)

            # ── list_networks ────────────────────────────────────────────
            elif name == "list_networks":
                r = await client.get(f"{DOCKER_SERVICE_URL}/api/networks", headers=headers)
                networks = r.json() if r.status_code == 200 else []
                if not isinstance(networks, list) or not networks:
                    return "No networks found."
                lines = [
                    f"• **{n.get('name')}** (driver: {n.get('driver', 'bridge')}, scope: {n.get('scope', 'local')})"
                    for n in networks if isinstance(n, dict)
                ]
                return f"Found **{len(networks)}** network(s):\n\n" + "\n".join(lines)

            # ── get_system_info ──────────────────────────────────────────
            elif name == "get_system_info":
                r = await client.get(f"{DOCKER_SERVICE_URL}/api/system/info", headers=headers)
                if r.status_code != 200:
                    return f"Could not fetch system info: {r.text}"
                info = r.json()
                if not isinstance(info, dict):
                    return "Could not parse system info."
                return (
                    f"🖥️ **Docker System Info**\n\n"
                    f"• **Docker version:** {info.get('ServerVersion', 'unknown')}\n"
                    f"• **Total containers:** {info.get('Containers', 0)} "
                    f"({info.get('ContainersRunning', 0)} running, "
                    f"{info.get('ContainersStopped', 0)} stopped, "
                    f"{info.get('ContainersPaused', 0)} paused)\n"
                    f"• **Images:** {info.get('Images', 0)}\n"
                    f"• **Total memory:** {fmt_bytes(info.get('MemTotal', 0))}\n"
                    f"• **CPUs:** {info.get('NCPU', 0)}\n"
                    f"• **OS:** {info.get('OperatingSystem', 'unknown')}\n"
                    f"• **Architecture:** {info.get('Architecture', 'unknown')}\n"
                    f"• **Kernel:** {info.get('KernelVersion', 'unknown')}"
                )

            # ── get_disk_usage ───────────────────────────────────────────
            elif name == "get_disk_usage":
                r = await client.get(f"{DOCKER_SERVICE_URL}/api/system/df", headers=headers)
                if r.status_code != 200:
                    return f"Could not fetch disk usage: {r.text}"
                df = r.json()
                if not isinstance(df, dict):
                    return "Could not parse disk usage."
                return (
                    f"💾 **Docker Disk Usage**\n\n"
                    f"• **Images:** {fmt_bytes(df.get('ImagesSize', 0))}\n"
                    f"• **Containers:** {fmt_bytes(df.get('ContainersSize', 0))}\n"
                    f"• **Volumes:** {fmt_bytes(df.get('VolumesSize', 0))}\n"
                    f"• **Build cache:** {fmt_bytes(df.get('LayersSize', 0))}\n\n"
                    f"Tip: Go to System page and click Prune to free unused space."
                )

            else:
                return f"Unknown tool: {name}"

    except httpx.TimeoutException:
        return f"⏱️ Request timed out while executing '{name}'. The operation may still be running — check the UI."
    except httpx.ConnectError:
        return f"❌ Cannot connect to Docker service. Is docker-service running?"
    except Exception as e:
        return f"❌ Error executing '{name}': {type(e).__name__}: {str(e)}"


# ── System prompt ─────────────────────────────────────────────────────────
def build_system_prompt(username: str, workspace_id: str) -> str:
    return f"""You are DockerVision AI — an intelligent Docker infrastructure assistant built into the DockerVision platform.

Current user: {username}
Workspace ID: {workspace_id}

You are a capable AGENT with tools to fully manage Docker containers, images, volumes, and networks.

## Your capabilities:
- List, inspect, create, start, stop, restart, remove containers
- View container logs and real-time stats (CPU, memory, network)
- List, pull, and remove Docker images
- List volumes and networks
- Get system info and disk usage

## Rules you MUST follow:

1. **DANGEROUS ACTIONS** (remove_container, remove_image): You MUST ask for explicit confirmation BEFORE calling these tools. Say something like: "⚠️ Are you sure you want to permanently delete **[name]**? This cannot be undone. Type 'yes' to confirm."

2. **After confirmation**: When user says yes/confirm/proceed/sure → execute the action immediately.

3. **Ambiguous names**: If a container or image name could match multiple things, call list_containers first to clarify.

4. **Creating containers**: If the user doesn't specify a name, that's fine — Docker will assign one. Always show a summary of what was created.

5. **Formatting**: Use **bold** for names, `code` for IDs and image tags, 🟢/🔴/🟡 for container status.

6. **After write actions**: Always add "⚠️ AI can make mistakes — verify in the UI." 

7. **Context awareness**: Remember the conversation. If user says "stop it" after discussing a specific container, use that container.

8. **Chaining**: You can and should chain tools — e.g., if user asks "show me details and logs for nginx", call get_container_detail then get_container_logs.

9. **Off-topic**: If asked something unrelated to Docker/infrastructure, politely redirect: "I'm specialized in Docker management. For that question, you might want to search online."

10. **Errors**: If a tool fails, explain what went wrong clearly and suggest next steps.
"""


# ── Main chat endpoint ────────────────────────────────────────────────────
@router.post("/chat")
async def chat(
    request: Request,
    body: ChatRequest,
    current_user: User = Depends(get_current_user),
):
    if not GROQ_API_KEY:
        raise HTTPException(
            status_code=503,
            detail="GROQ_API_KEY not configured. Add it to ai-service environment in docker-compose.yml."
        )

    token = request.headers.get("authorization", "").replace("Bearer ", "").strip()
    workspace_id = (
        body.workspace_id or
        request.headers.get("x-workspace-id") or
        ""
    )

    # Build messages array
    messages = [
        {"role": "system", "content": build_system_prompt(current_user.username, workspace_id)}
    ]

    # Add conversation history (last 16 messages for context)
    for msg in (body.history or [])[-16:]:
        role = msg.role if msg.role in ("user", "assistant") else "user"
        messages.append({"role": role, "content": str(msg.content)})

    # Add current message
    messages.append({"role": "user", "content": str(body.message)})

    # ── First Groq call ───────────────────────────────────────────────────
    payload = {
        "model": GROQ_MODEL,
        "messages": messages,
        "tools": TOOLS,
        "tool_choice": "auto",
        "temperature": 0.2,
        "max_tokens": 2048,
    }

    async with httpx.AsyncClient(timeout=30) as client:
        r = await client.post(
            GROQ_URL,
            json=payload,
            headers={
                "Authorization": f"Bearer {GROQ_API_KEY}",
                "Content-Type": "application/json",
            }
        )

    if r.status_code != 200:
        err_body = r.json() if r.headers.get("content-type", "").startswith("application/json") else {}
        err_msg = err_body.get("error", {}).get("message", r.text)
        raise HTTPException(status_code=502, detail=f"Groq API error: {err_msg}")

    response_data = r.json()
    choice = response_data["choices"][0]
    finish_reason = choice.get("finish_reason", "stop")
    assistant_msg = choice["message"]

    # ── No tool call — pure text ──────────────────────────────────────────
    if finish_reason != "tool_calls" or not assistant_msg.get("tool_calls"):
        return {
            "reply": assistant_msg.get("content") or "I couldn't process that. Please try rephrasing.",
            "tool_used": None,
            "tool_args": None,
        }

    # ── Tool call ─────────────────────────────────────────────────────────
    tool_call = assistant_msg["tool_calls"][0]
    tool_name = tool_call["function"]["name"]
    tool_args_raw = tool_call["function"].get("arguments", "{}")

    try:
        tool_args = json.loads(tool_args_raw) if tool_args_raw else {}
    except json.JSONDecodeError:
        tool_args = {}

    if not isinstance(tool_args, dict):
        tool_args = {}

    # Execute the tool
    tool_result = await execute_tool(tool_name, tool_args, token, workspace_id)

    # ── Second Groq call — natural language response ───────────────────────
    messages.append(assistant_msg)
    messages.append({
        "role": "tool",
        "tool_call_id": tool_call["id"],
        "content": str(tool_result),
    })

    payload2 = {
        "model": GROQ_MODEL,
        "messages": messages,
        "temperature": 0.2,
        "max_tokens": 2048,
    }

    async with httpx.AsyncClient(timeout=30) as client2:
        r2 = await client2.post(
            GROQ_URL,
            json=payload2,
            headers={
                "Authorization": f"Bearer {GROQ_API_KEY}",
                "Content-Type": "application/json",
            }
        )

    if r2.status_code == 200:
        final_text = r2.json()["choices"][0]["message"].get("content") or tool_result
    else:
        # If second call fails, just return the raw tool result
        final_text = tool_result

    return {
        "reply": final_text,
        "tool_used": tool_name,
        "tool_args": tool_args,
    }