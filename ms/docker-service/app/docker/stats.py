import time
from typing import Dict, Any


def normalise_stats(raw: Dict[str, Any], name: str = "") -> Dict[str, Any]:
    """
    Normalise raw Docker stats API response into clean metrics.
    CPU% calculation: (cpu_delta / system_delta) * num_cpus * 100
    """
    try:
        cpu_delta = (
            raw["cpu_stats"]["cpu_usage"]["total_usage"]
            - raw["precpu_stats"]["cpu_usage"]["total_usage"]
        )
        system_delta = (
            raw["cpu_stats"].get("system_cpu_usage", 0)
            - raw["precpu_stats"].get("system_cpu_usage", 0)
        )
        num_cpus = raw["cpu_stats"].get("online_cpus") or len(
            raw["cpu_stats"]["cpu_usage"].get("percpu_usage", [1])
        )
        cpu_pct = (
            (cpu_delta / system_delta) * num_cpus * 100.0
            if system_delta > 0
            else 0.0
        )
    except (KeyError, ZeroDivisionError, TypeError):
        cpu_pct = 0.0

    try:
        mem_stats = raw.get("memory_stats", {})
        cache = mem_stats.get("stats", {}).get("cache", 0)
        mem_usage = mem_stats.get("usage", 0) - cache
        mem_limit = mem_stats.get("limit", 1)
        mem_pct = (mem_usage / mem_limit) * 100.0 if mem_limit > 0 else 0.0
    except (KeyError, ZeroDivisionError, TypeError):
        mem_usage = 0
        mem_limit = 0
        mem_pct = 0.0

    try:
        nets = raw.get("networks", {})
        net_rx = sum(v.get("rx_bytes", 0) for v in nets.values())
        net_tx = sum(v.get("tx_bytes", 0) for v in nets.values())
    except (AttributeError, TypeError):
        net_rx = 0
        net_tx = 0

    try:
        blkio = raw.get("blkio_stats", {}).get("io_service_bytes_recursive") or []
        block_read = blkio[0].get("value", 0) if len(blkio) > 0 else 0
        block_write = blkio[1].get("value", 0) if len(blkio) > 1 else 0
    except (IndexError, TypeError, KeyError):
        block_read = 0
        block_write = 0

    pids = raw.get("pids_stats", {}).get("current", 0)

    return {
        "id": raw.get("id", "")[:12],
        "name": name.lstrip("/"),
        "ts": int(time.time()),
        "cpu_pct": round(cpu_pct, 2),
        "mem_usage": mem_usage,
        "mem_limit": mem_limit,
        "mem_pct": round(mem_pct, 1),
        "net_rx": net_rx,
        "net_tx": net_tx,
        "block_read": block_read,
        "block_write": block_write,
        "pids": pids,
    }
