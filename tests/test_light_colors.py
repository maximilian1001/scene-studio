"""Own color per light (light_colors): exactly this color, in static and dynamic scenes, and changes by hand."""

from homeassistant.core import HomeAssistant

from custom_components.scene_studio.const import OWN_COLORS_PRESET_ID
from custom_components.scene_studio.dynamic_scenes import DynamicScene

from .test_custom_presets import runtime, setup, userdata, ws  # noqa: F401  (fixture and helper)
from .test_target_exclude import PRESET, _home, auto_enable_custom_integrations  # noqa: F401  (fixture and helper)

RED = {"x": 0.68, "y": 0.31}
CEILING, LAMP = "light.office_ceiling", "light.office_lamp"


async def _call(hass, service, data, **kwargs):
    await hass.services.async_call("scene_studio", service, data, blocking=True, **kwargs)
    await hass.async_block_till_done()


def _of(calls, entity_id):
    return [c for c in calls if c["entity_id"] == entity_id]


async def test_own_color_and_brightness_per_light(hass: HomeAssistant, monkeypatch, userdata):
    calls, _areas, _devices, _night = await _home(hass, monkeypatch)
    hass.states.async_set(LAMP, "on", {
        "supported_color_modes": ["color_temp"], "color_mode": "color_temp",
        "min_color_temp_kelvin": 2200, "max_color_temp_kelvin": 4000})
    await _call(hass, "apply_preset", {
        "preset_id": PRESET, "targets": {"entity_id": [CEILING, LAMP]}, "shuffle": True, "saturation": 80,
        "light_colors": {CEILING: RED, LAMP: {"kelvin": 6000}}, "light_brightness": {CEILING: 20}})
    assert _of(calls, CEILING) == [{"entity_id": CEILING, "brightness": 51, "transition": 1, "xy_color": (0.68, 0.31)}]
    assert _of(calls, LAMP)[0]["color_temp_kelvin"] == 4000  # the coolest white the light has


async def test_white_tone_on_a_color_light_and_color_on_a_white_light(hass: HomeAssistant, monkeypatch, userdata):
    calls, _areas, _devices, _night = await _home(hass, monkeypatch)
    hass.states.async_set(LAMP, "on", {"supported_color_modes": ["color_temp"], "color_mode": "color_temp"})
    await _call(hass, "apply_preset", {
        "preset_id": PRESET, "targets": {"entity_id": [CEILING, LAMP]},
        "light_colors": {CEILING: {"kelvin": 2700}, LAMP: RED}})
    assert 0.44 < _of(calls, CEILING)[0]["xy_color"][0] < 0.48
    assert "color_temp_kelvin" in _of(calls, LAMP)[0] and "xy_color" not in _of(calls, LAMP)[0]


async def test_other_lights_get_the_preset_and_groups_pass_their_color_on(hass: HomeAssistant, monkeypatch, userdata):
    calls, _areas, _devices, _night = await _home(hass, monkeypatch)
    await _call(hass, "apply_preset", {
        "preset_id": PRESET, "targets": {"entity_id": [CEILING, LAMP]}, "light_colors": {"light.ceilings": RED}})
    assert _of(calls, CEILING)[0]["xy_color"] == (0.68, 0.31)
    assert _of(calls, LAMP)[0]["xy_color"] != (0.68, 0.31)


async def test_saved_scene_with_own_colors(hass: HomeAssistant, monkeypatch, userdata):
    calls, _areas, _devices, _night = await _home(hass, monkeypatch)
    colors = {CEILING: RED, LAMP: {"kelvin": 2700}}
    await _call(hass, "save_scene", {
        "id": "own", "name": "Own", "preset_id": OWN_COLORS_PRESET_ID, "targets": {"entity_id": [CEILING, LAMP]},
        "light_colors": colors, "light_brightness": {CEILING: 40, LAMP: 5}})
    assert runtime(hass).saved_scenes.get("own")["light_colors"] == colors
    await hass.services.async_call("scene", "turn_on", {"entity_id": "scene.own"}, blocking=True)
    await hass.async_block_till_done()
    assert _of(calls, CEILING)[0]["xy_color"] == (0.68, 0.31) and _of(calls, CEILING)[0]["brightness"] == 102
    assert _of(calls, LAMP)[0]["brightness"] == 13


async def test_a_dynamic_scene_leaves_own_colors_alone(hass: HomeAssistant, monkeypatch, userdata):
    calls, _areas, _devices, _night = await _home(hass, monkeypatch)
    monkeypatch.setattr(DynamicScene, "start_loop", lambda self: None)
    await _call(hass, "start_dynamic_scene", {
        "preset_id": PRESET, "targets": {"entity_id": [CEILING, LAMP]}, "interval": 60,
        "light_colors": {CEILING: RED}}, return_response=True)
    assert [c["xy_color"] for c in _of(calls, CEILING)] == [(0.68, 0.31)]
    assert runtime(hass).dynamic_scenes.get_all()[0].parameters["light_entity_ids"] == [LAMP]


async def test_changes_by_hand_in_a_running_dynamic_scene(hass: HomeAssistant, monkeypatch, userdata, hass_ws_client):
    await _home(hass, monkeypatch)
    monkeypatch.setattr(DynamicScene, "start_loop", lambda self: None)
    client = await hass_ws_client(hass)
    await _call(hass, "start_dynamic_scene", {
        "preset_id": PRESET, "targets": {"entity_id": [CEILING, LAMP]}, "interval": 60}, return_response=True)
    manager = runtime(hass).dynamic_scenes
    message = {"type": "scene_studio/light_changed"}

    assert (await ws(client, {**message, "brightness": {CEILING: 30, "light.hallway_lamp": 10}}))["success"]
    scene = manager.get_all()[0]
    assert scene.parameters["light_brightness"] == {CEILING: 30}
    assert (await ws(client, {**message, "color": [CEILING]}))["success"]
    assert scene.parameters["light_entity_ids"] == [LAMP]
    assert (await ws(client, {**message, "color": [LAMP]}))["success"]
    assert not list(manager.get_all())  # nothing left to change


async def test_reading_users_cannot_change_a_running_scene(hass: HomeAssistant, monkeypatch, userdata, hass_ws_client, hass_read_only_access_token):
    await _home(hass, monkeypatch)
    client = await hass_ws_client(hass, hass_read_only_access_token)
    answer = await ws(client, {"type": "scene_studio/light_changed", "color": [CEILING]})
    assert not answer["success"] and answer["error"]["code"] == "unauthorized"
