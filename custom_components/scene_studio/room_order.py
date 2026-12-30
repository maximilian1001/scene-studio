# Added by maximilian1001 (2026): order of the rooms in the room view.

"""Order of the rooms: the one of Home Assistant (areas and floors, nothing to store) or an own one."""

from __future__ import annotations

from homeassistant.core import HomeAssistant
from homeassistant.helpers.storage import Store

from .const import DOMAIN

STORAGE_VERSION = 1
STORAGE_KEY = f"{DOMAIN}.room_order"
MODES = ("ha", "custom")


class RoomOrder:
    def __init__(self, hass: HomeAssistant):
        self._store = Store(hass, STORAGE_VERSION, STORAGE_KEY)
        self._mode = "ha"
        self._order: list[str] = []

    async def async_load(self) -> None:
        stored = await self._store.async_load() or {}
        self._mode = stored.get("mode", "ha")
        self._order = stored.get("order", [])

    def get(self) -> dict:
        """The mode and the own order (area ids), which is kept while the order of Home Assistant is used."""
        return {"mode": self._mode, "order": list(self._order)}

    async def async_set(self, mode: str, order: list[str] | None = None) -> None:
        self._mode = mode
        if order is not None:
            self._order = list(dict.fromkeys(order))
        await self._store.async_save(self.get())
