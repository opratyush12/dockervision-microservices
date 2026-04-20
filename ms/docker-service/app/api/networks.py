from fastapi import APIRouter, Depends, Query, Request
from typing import Optional
import json

from app.dependencies import get_current_user, require_operator, get_docker_client
from app.models.user import User
from app.schemas.network import NetworkCreateRequest, NetworkConnectRequest, NetworkDisconnectRequest
from app.docker.exceptions import handle_docker_error

router = APIRouter()

WORKSPACE_LABEL = "dv.workspace"


def get_workspace_id(request: Request) -> Optional[str]:
    return request.headers.get("x-workspace-id")


@router.get("")
async def list_networks(
    request: Request,
    filters: Optional[str] = Query(None),
    current_user: User = Depends(get_current_user),
    client=Depends(get_docker_client),
):
    try:
        workspace_id = get_workspace_id(request)
        filter_dict = json.loads(filters) if filters else {}

        if workspace_id:
            # Show workspace networks + built-in Docker networks (bridge, host, none)
            # We can't label built-ins, so we fetch all and filter manually
            all_networks = client.api.networks(filters=filter_dict if filter_dict else {})
            built_in = {"bridge", "host", "none"}
            result = []
            for n in all_networks:
                labels = n.get("Labels") or {}
                name = n.get("Name", "")
                # Include if: built-in network OR has our workspace label
                if name in built_in or labels.get(WORKSPACE_LABEL) == workspace_id:
                    result.append(_format_network(n))
            return result
        else:
            networks = client.api.networks(filters=filter_dict if filter_dict else {})
            return [_format_network(n) for n in networks]

    except Exception as e:
        raise handle_docker_error(e)


def _format_network(n):
    return {
        "id": n.get("Id", "")[:12],
        "full_id": n.get("Id", ""),
        "name": n.get("Name", ""),
        "driver": n.get("Driver", "bridge"),
        "scope": n.get("Scope", "local"),
        "internal": n.get("Internal", False),
        "ipam": n.get("IPAM"),
        "labels": n.get("Labels") or {},
        "containers": n.get("Containers") or {},
        "created": n.get("Created"),
    }


@router.get("/topology")
async def get_topology(
    request: Request,
    current_user: User = Depends(get_current_user),
    client=Depends(get_docker_client),
):
    """Return workspace-scoped network topology."""
    try:
        workspace_id = get_workspace_id(request)

        # Get containers scoped to workspace
        container_filters = {}
        if workspace_id:
            container_filters["label"] = [f"{WORKSPACE_LABEL}={workspace_id}"]

        containers_raw = client.containers.list(
            all=True,
            filters=container_filters if container_filters else None
        )

        # Get workspace-scoped container IDs for network filtering
        ws_container_ids = {c.id for c in containers_raw}

        networks_raw = client.api.networks()
        built_in = {"bridge", "host", "none"}

        networks = []
        for n in networks_raw:
            labels = n.get("Labels") or {}
            name = n.get("Name", "")
            # Include network if it's built-in or belongs to workspace
            if workspace_id and name not in built_in and labels.get(WORKSPACE_LABEL) != workspace_id:
                # Still include if it has workspace containers connected
                net_containers = n.get("Containers") or {}
                has_ws_container = any(cid in ws_container_ids for cid in net_containers)
                if not has_ws_container:
                    continue

            containers_in_net = []
            for cid, cinfo in (n.get("Containers") or {}).items():
                # Only include containers that belong to this workspace
                if workspace_id and cid not in ws_container_ids:
                    continue
                containers_in_net.append({
                    "id": cid[:12],
                    "name": cinfo.get("Name", ""),
                    "ip": cinfo.get("IPv4Address", "").split("/")[0],
                    "mac": cinfo.get("MacAddress", ""),
                })
            networks.append({
                "id": n["Id"][:12],
                "full_id": n["Id"],
                "name": n["Name"],
                "driver": n.get("Driver", "bridge"),
                "subnet": (n.get("IPAM", {}).get("Config") or [{}])[0].get("Subnet", ""),
                "gateway": (n.get("IPAM", {}).get("Config") or [{}])[0].get("Gateway", ""),
                "containers": containers_in_net,
            })

        port_bindings = []
        volume_mounts = []
        for c in containers_raw:
            try:
                raw = client.api.inspect_container(c.id)
                hc = raw.get("HostConfig", {})
                for cp, bindings in (hc.get("PortBindings") or {}).items():
                    if bindings:
                        for b in bindings:
                            port_bindings.append({
                                "container_id": c.id[:12],
                                "container_name": c.name,
                                "container_port": cp,
                                "host_port": b.get("HostPort", ""),
                                "host_ip": b.get("HostIp", ""),
                            })
                for mount in (raw.get("Mounts") or []):
                    if mount.get("Type") == "volume":
                        volume_mounts.append({
                            "container_id": c.id[:12],
                            "container_name": c.name,
                            "volume_name": mount.get("Name", ""),
                            "destination": mount.get("Destination", ""),
                            "mode": mount.get("Mode", "rw"),
                        })
            except Exception:
                continue

        return {
            "networks": networks,
            "port_bindings": port_bindings,
            "volume_mounts": volume_mounts,
        }
    except Exception as e:
        raise handle_docker_error(e)


@router.post("/create")
async def create_network(
    request: Request,
    body: NetworkCreateRequest,
    current_user: User = Depends(require_operator),
    client=Depends(get_docker_client),
):
    try:
        workspace_id = get_workspace_id(request)

        labels = dict(body.labels or {})
        if workspace_id:
            labels[WORKSPACE_LABEL] = workspace_id
            labels["dv.created_by"] = current_user.username

        network = client.api.create_network(
            body.name,
            driver=body.driver,
            internal=body.internal,
            labels=labels,
            ipam=body.ipam,
            options=body.options,
        )
        return {"id": network["Id"][:12], "name": body.name}
    except Exception as e:
        raise handle_docker_error(e)


@router.get("/{network_id}/inspect")
async def inspect_network(
    network_id: str,
    current_user: User = Depends(get_current_user),
    client=Depends(get_docker_client),
):
    try:
        return client.api.inspect_network(network_id)
    except Exception as e:
        raise handle_docker_error(e)


@router.post("/{network_id}/connect")
async def connect_container(
    network_id: str,
    body: NetworkConnectRequest,
    current_user: User = Depends(require_operator),
    client=Depends(get_docker_client),
):
    try:
        client.api.connect_container_to_network(
            body.container,
            network_id,
            ipv4_address=body.ipv4_address,
            aliases=body.aliases,
        )
        return {"status": "connected"}
    except Exception as e:
        raise handle_docker_error(e)


@router.post("/{network_id}/disconnect")
async def disconnect_container(
    network_id: str,
    body: NetworkDisconnectRequest,
    current_user: User = Depends(require_operator),
    client=Depends(get_docker_client),
):
    try:
        client.api.disconnect_container_from_network(body.container, network_id, force=body.force)
        return {"status": "disconnected"}
    except Exception as e:
        raise handle_docker_error(e)


@router.delete("/prune")
async def prune_networks(
    request: Request,
    current_user: User = Depends(require_operator),
    client=Depends(get_docker_client),
):
    try:
        workspace_id = get_workspace_id(request)
        filters = {}
        if workspace_id:
            filters["label"] = [f"{WORKSPACE_LABEL}={workspace_id}"]
        result = client.api.prune_networks(filters=filters if filters else None)
        return {"networks_deleted": result.get("NetworksDeleted") or []}
    except Exception as e:
        raise handle_docker_error(e)


@router.delete("/{network_id}")
async def remove_network(
    network_id: str,
    current_user: User = Depends(require_operator),
    client=Depends(get_docker_client),
):
    try:
        client.api.remove_network(network_id)
        return {"status": "removed"}
    except Exception as e:
        raise handle_docker_error(e)