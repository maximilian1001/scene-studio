# Rooms

The **Rooms** tab is for using your lights: see what is on, dim, change colors, start scenes – without the scene editor.
A room is an area of Home Assistant with at least one light.

## Overview

Every room is a card in the colors its lights have right now, with a switch and a brightness slider for the whole room.
The slider keeps the proportions: a light at half the brightness of another stays at half. Lights that are off stay off;
if all are off, the slider turns the room on. Swiping up or down across a slider scrolls the page and dims nothing. Tap a card to open the room.

The [zones](#zones) of a room are smaller cards under it, each with its active scene, a slider and a switch. Tap one to open
the room with this zone.

**Sort** (admins) changes the order of the rooms for all users and devices:

- **As in Home Assistant** (default): floors and areas in the order of *Settings → Areas*. Moving a room here changes the
  order of the areas in Home Assistant itself. Rooms can be moved within their floor.
- **Own order**: only for Scene Studio, without floors. New rooms go to the end. The order is kept when you switch back.

## In a room

**← Rooms** at the top left, the **Rooms** tab and the back button of the phone lead back to all rooms.

- **Scenes** of the room: tap to start. The active scene has a pencil that opens the [scene editor](Panel.md#scene-editor).
  **Arrange** sorts the scenes, with a zone chosen those of the zone.
- **Lights**, each in its current color:
  - **Tap** opens the color wheel (a plain on/off light is switched).
  - **Hold** and move the finger up or down to dim. With the keyboard: arrow up and down.
  - The switch turns the light on or off.

Hue rooms and light groups are shown as their single lights.

## Zones

A zone is a part of a room you control on its own, for example the ceiling lights and the low lights of a living room.
Zones are **light groups of Home Assistant**: group helpers, Hue zones and Zigbee2MQTT groups. A group can be a zone if
all of its lights are in the room and it does not contain every light of the room.

1. Open the room and tap **Zones** (admins only), choose the groups and save. The choice applies to all users and devices.
2. A row with **All** and your zones appears above the scenes. Choose a zone: the slider, the switch, the lights, the
   scenes and **Save current light** now apply to this zone only.

- A scene belongs to a zone when all of its lights are in it; you do not have to assign it. Every other scene is under **All**.
- Every zone shows the scene that is active on its lights. A scene of the whole room is active in all zones until a zone
  gets its own.
- To create a zone that mixes brands: *Settings → Devices & services → Helpers → Create helper → Group → Light group*.
- The name of a zone is the name of the group. Rename the group to change it.
- The scenes tab, the room card and `step_room_scene` do not know zones: there, scenes of zones are scenes of the room.

## Color wheel

- Lights with the same color share **one pin** and move together. The number says how many they are.
- Tap one light of a shared pin below the wheel to take it out and change only that one.
- Let a pin go close to another one and the lights join.
- Lights that share a pin stay together, although different models report the same color slightly differently.
- Tap anywhere on the wheel to put the selected lights there.
- The two round buttons switch between colors and white tones (2000–6500 K).
- The slider dims the selected lights together.

## Save the current light

**Save current light** stores what every light of the room shows right now: color or white tone, brightness, running effect,
or off. Save it to the active scene or as a new one. Dynamic, music and time of day scenes cannot take the light over,
they get their colors from elsewhere; save a new scene then.

Lights that are not available are left out of a new scene. When you update a scene, they keep the values it had for them.
An updated scene lists its lights one by one: lights you add to the room later are not part of it until you add them.

## Own color per light

The scene editor offers **Own color** under *Light details* for every light. In services and saved scenes it is the field `light_colors`:

```yaml
action: scene_studio.apply_preset
data:
  preset_id: e71b2ef3-1b15-4c4b-b036-4b3d6efe58f8
  targets:
    area_id: living_room
  light_colors:
    light.cube: {x: 0.56, y: 0.4}
    light.bulb: {kelvin: 2700}
  light_brightness:
    light.cube: 40
```

- An own color is used exactly as it is: no shuffle, color intensity, room canvas or gradient.
- In a dynamic scene the light gets its color once and keeps it, the others go on changing.
- Lights that only do white tones get the nearest one. A color for a group applies to its lights.
- An effect or WLED preset of the light wins over its own color.

## While a dynamic scene runs

A light you give another color leaves the running scene. Dimming does not end it: the scene goes on with the new brightness.

## Many changes in a row

While you drag, only the newest change of each light is sent, and the lights take turns. Hue lights get at most ten
commands per second together, so the bridge is not flooded.
