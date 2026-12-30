"""Zones of a room: stored light groups by area, only admins change them."""

from homeassistant.core import HomeAssistant

from custom_components.scene_studio.zones import RoomZones

from .test_custom_presets import runtime, setup, userdata, ws  # noqa: F401  (fixture and helper)
from .test_target_exclude import auto_enable_custom_integrations  # noqa: F401  (fixture)


async def test_zones_are_stored_in_order_and_removed(hass: HomeAssistant):
    zones = RoomZones(hass)
    await zones.async_load()
    assert zones.get_all() == {}
    await zones.async_set("living", ["light.low", "light.top", "light.low"])
    await zones.async_set("kitchen", ["light.k"])
    again = RoomZones(hass)
    await again.async_load()
    assert again.get_all() == {"living": ["light.low", "light.top"], "kitchen": ["light.k"]}
    await again.async_set("kitchen", [])
    assert again.get_all() == {"living": ["light.low", "light.top"]}


async def test_commands(hass: HomeAssistant, hass_ws_client, hass_read_only_access_token, monkeypatch, userdata):
    await setup(hass, monkeypatch)
    admin = await hass_ws_client(hass)
    r = await ws(admin, {"type": "scene_studio/set_zones", "area_id": "living", "groups": ["light.low"]})
    assert r["result"] == {"zones": {"living": ["light.low"]}}
    assert not (await ws(admin, {"type": "scene_studio/set_zones", "area_id": "living", "groups": ["switch.x"]}))["success"]
    guest = await hass_ws_client(hass, hass_read_only_access_token)
    assert not (await ws(guest, {"type": "scene_studio/set_zones", "area_id": "living", "groups": []}))["success"]
    assert (await ws(guest, {"type": "scene_studio/get_zones"}))["result"] == {"zones": {"living": ["light.low"]}}
