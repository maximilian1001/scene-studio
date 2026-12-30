# Added by maximilian1001 (2026): zones of a room, the light groups chosen for it in the room view.

"""A zone is a light group of Home Assistant (group helper, Hue zone, Zigbee2MQTT group) with lights of one
room. Stored is only which groups a room shows and in which order; the lights come from the group itself."""

from __future__ import annotations

from homeassistant.core import HomeAssistant
from homeassistant.helpers.storage import Store

from .const import DOMAIN

STORAGE_VERSION = 1
STORAGE_KEY = f"{DOMAIN}.zones"


class RoomZones:
    def __init__(self, hass: HomeAssistant):
        self._store = Store(hass, STORAGE_VERSION, STORAGE_KEY)
        self._zones: dict[str, list[str]] = {}

    async def async_load(self) -> None:
        self._zones = (await self._store.async_load() or {}).get("zones", {})

    def get_all(self) -> dict[str, list[str]]:
        """Light groups by area id."""
        return {area_id: list(groups) for area_id, groups in self._zones.items()}

    async def async_set(self, area_id: str, groups: list[str]) -> None:
        groups = list(dict.fromkeys(groups))
        if groups:
            self._zones[area_id] = groups
        else:
            self._zones.pop(area_id, None)
        await self._store.async_save({"zones": self._zones})
