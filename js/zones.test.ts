// Zones of a room: which groups fit, which scene belongs where and which one is active.

import {describe, expect, it} from "vitest";
import {Zone, activeSceneOn, fitsRoom, zoneOfScene} from "./zones";

const ROOM = ["light.a", "light.b", "light.c", "light.d"];
const zones: Array<Zone> = [
    {id: "light.top", name: "Top", lights: ["light.a", "light.b"]},
    {id: "light.low", name: "Low", lights: ["light.c", "light.d"]}
];
const scene = (id: string, lights: Array<string>) => ({scene: {id} as any, entityId: "scene." + id, lights});
const scenes = [scene("room", ROOM), scene("top", ["light.a", "light.b"]), scene("low", ["light.c"])];
const hass = (times: {[id: string]: string}, on = ROOM) => ({states: {
    ...Object.fromEntries(Object.entries(times).map(([id, t]) => ["scene." + id, {state: `2026-01-01T${t}:00+00:00`}])),
    ...Object.fromEntries(ROOM.map(id => [id, {state: on.includes(id) ? "on" : "off"}]))
}});

describe("zones", () => {
    it("are groups with some of the lights of the room and no others", () => {
        expect(fitsRoom(["light.a"], ROOM)).toBe(true);
        expect(fitsRoom(ROOM, ROOM)).toBe(false);
        expect(fitsRoom(["light.a", "light.hall"], ROOM)).toBe(false);
        expect(fitsRoom([], ROOM)).toBe(false);
    });
    it("own the scenes whose lights are all theirs", () => {
        expect(zoneOfScene(["light.c"], zones)).toBe("light.low");
        expect(zoneOfScene(["light.b", "light.c"], zones)).toBeUndefined();
        expect(zoneOfScene([], zones)).toBeUndefined();
        expect(zoneOfScene(["light.a"], [...zones, {id: "light.one", name: "One", lights: ["light.a"]}])).toBe("light.one");
    });
    it("each show their own active scene", () => {
        const h = hass({room: "10:00", top: "11:00", low: "09:00"});
        expect(activeSceneOn(h, zones[0].lights, scenes, [])).toBe("top");
        expect(activeSceneOn(h, zones[1].lights, scenes, [])).toBe("room");
        expect(activeSceneOn(h, ROOM, scenes, [])).toBe("top");
        expect(activeSceneOn(hass({top: "11:00"}, ["light.c"]), zones[0].lights, scenes, [])).toBeUndefined();
        const running = [{parameters: {saved_scene_id: "room", light_entity_ids: ["light.c", "light.d"]}}] as any;
        expect(activeSceneOn(h, zones[1].lights, scenes, running)).toBe("room");
        expect(activeSceneOn(h, zones[0].lights, scenes, running)).toBe("top");
    });
});
