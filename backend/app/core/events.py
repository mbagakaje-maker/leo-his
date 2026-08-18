from typing import Callable
from collections import defaultdict
import uuid
from datetime import datetime

class EventBus:
    def __init__(self):
        self._subscribers: dict[str, list[Callable]] = defaultdict(list)

    def subscribe(self, event_type: str, handler: Callable):
        self._subscribers[event_type].append(handler)

    def publish(self, event_type: str, resource_type: str, resource_id: str,
                actor_id: str, actor_role: str, payload: dict):
        event = {
            "event_id": str(uuid.uuid4()),
            "event_type": event_type,
            "resource_type": resource_type,
            "resource_id": resource_id,
            "actor_id": actor_id,
            "actor_role": actor_role,
            "timestamp": datetime.utcnow().isoformat(),
            "payload": payload,
            "version": 1,
        }
        for handler in self._subscribers.get(event_type, []):
            handler(event)
        for handler in self._subscribers.get("*", []):
            handler(event)
        return event

event_bus = EventBus()
