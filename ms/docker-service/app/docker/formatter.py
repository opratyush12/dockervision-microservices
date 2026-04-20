from datetime import datetime
from typing import Dict, Any, List
import re


def format_container(raw: Dict[str, Any]) -> Dict[str, Any]:
    """Format raw Docker container inspect response into clean dict."""
    ports = []
    port_bindings = raw.get("HostConfig", {}).get("PortBindings") or {}
    for container_port, bindings in port_bindings.items():
        if bindings:
            for b in bindings:
                cp, proto = container_port.split("/") if "/" in container_port else (container_port, "tcp")
                ports.append({
                    "host_ip": b.get("HostIp", ""),
                    "host_port": b.get("HostPort", ""),
                    "container_port": cp,
                    "protocol": proto,
                })

    networks = {}
    net_settings = raw.get("NetworkSettings", {}).get("Networks", {}) or {}
    for net_name, net_info in net_settings.items():
        networks[net_name] = {
            "ip_address": net_info.get("IPAddress", ""),
            "gateway": net_info.get("Gateway", ""),
            "mac_address": net_info.get("MacAddress", ""),
            "subnet": "",
            "network_id": net_info.get("NetworkID", ""),
        }

    mounts = []
    for m in raw.get("Mounts", []):
        mounts.append({
            "type": m.get("Type", "bind"),
            "source": m.get("Source", ""),
            "destination": m.get("Destination", ""),
            "mode": m.get("Mode", "rw"),
            "rw": m.get("RW", True),
        })

    config = raw.get("Config", {}) or {}
    host_config = raw.get("HostConfig", {}) or {}
    state = raw.get("State", {}) or {}

    restart_policy = host_config.get("RestartPolicy", {}) or {}

    labels = config.get("Labels") or {}

    created_str = raw.get("Created", "")
    try:
        created = datetime.fromisoformat(created_str.replace("Z", "+00:00"))
    except Exception:
        created = datetime.utcnow()

    name = raw.get("Name", "").lstrip("/")

    return {
        "id": raw.get("Id", "")[:12],
        "full_id": raw.get("Id", ""),
        "name": name,
        "image": config.get("Image", ""),
        "image_id": raw.get("Image", ""),
        "status": state.get("Status", "unknown"),
        "state": state.get("Status", "unknown"),
        "created": created,
        "ports": ports,
        "networks": networks,
        "labels": labels,
        "mounts": mounts,
        "env": config.get("Env") or [],
        "cmd": config.get("Cmd") or [],
        "entrypoint": config.get("Entrypoint") or [],
        "hostname": config.get("Hostname", ""),
        "restart_policy": {
            "name": restart_policy.get("Name", "no"),
            "maximum_retry_count": restart_policy.get("MaximumRetryCount", 0),
        },
        "platform": raw.get("Platform", ""),
        "working_dir": config.get("WorkingDir", ""),
        "user": config.get("User", ""),
        "exit_code": state.get("ExitCode", 0),
        "started_at": state.get("StartedAt", ""),
        "finished_at": state.get("FinishedAt", ""),
        "compose_project": labels.get("com.docker.compose.project"),
    }


def mask_sensitive_env(env_list: List[str]) -> List[str]:
    """Mask sensitive environment variable values."""
    SENSITIVE_PATTERNS = re.compile(
        r"(SECRET|KEY|TOKEN|PASSWORD|CREDENTIAL|APIKEY|API_KEY|PASS|AUTH)",
        re.IGNORECASE,
    )
    result = []
    for item in env_list:
        if "=" in item:
            key, _ = item.split("=", 1)
            if SENSITIVE_PATTERNS.search(key):
                result.append(f"{key}=***MASKED***")
            else:
                result.append(item)
        else:
            result.append(item)
    return result
