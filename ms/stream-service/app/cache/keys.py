CONTAINER_LIST_TTL = 5       # seconds
IMAGE_LIST_TTL = 30
VOLUME_LIST_TTL = 15
NETWORK_LIST_TTL = 15
SYSTEM_INFO_TTL = 60

def container_list_key(host_id: str = "default") -> str:
    return f"containers:{host_id}:list"

def image_list_key(host_id: str = "default") -> str:
    return f"images:{host_id}:list"

def volume_list_key(host_id: str = "default") -> str:
    return f"volumes:{host_id}:list"

def network_list_key(host_id: str = "default") -> str:
    return f"networks:{host_id}:list"

def system_info_key(host_id: str = "default") -> str:
    return f"system:{host_id}:info"
