"""Order of the rooms in the room view: mode and own order, only admins change them."""

from homeassistant.core import HomeAssistant

from custom_components.scene_studio.room_order import RoomOrder

from .test_custom_presets import runtime, setup, userdata, ws  # noqa: F401  (fixture and helper)
from .test_target_exclude import auto_enable_custom_integrations  # noqa: F401  (fixture)


async def test_own_order_is_kept_while_the_order_of_home_assistant_is_used(hass: HomeAssistant):
    order = RoomOrder(hass)
    await order.async_load()
    assert order.get() == {"mode": "ha", "order": []}
    await order.async_set("custom", ["living", "kitchen", "living"])
    await order.async_set("ha")
    again = RoomOrder(hass)
    await again.async_load()
    assert again.get() == {"mode": "ha", "order": ["living", "kitchen"]}


async def test_commands(hass: HomeAssistant, hass_ws_client, hass_read_only_access_token, monkeypatch, userdata):
    await setup(hass, monkeypatch)
    admin = await hass_ws_client(hass)
    r = await ws(admin, {"type": "scene_studio/set_room_order", "mode": "custom", "order": ["living"]})
    assert r["result"] == {"mode": "custom", "order": ["living"]}
    assert not (await ws(admin, {"type": "scene_studio/set_room_order", "mode": "name"}))["success"]
    guest = await hass_ws_client(hass, hass_read_only_access_token)
    assert not (await ws(guest, {"type": "scene_studio/set_room_order", "mode": "ha"}))["success"]
    assert (await ws(guest, {"type": "scene_studio/get_room_order"}))["result"] == {"mode": "custom", "order": ["living"]}
