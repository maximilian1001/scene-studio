// Added by maximilian1001 (2026): zones of a room - light groups of Home Assistant whose lights are all in
// this room. Which scene belongs to which zone follows from its lights. No React here (tests: zones.test.ts).

import {RunningScene} from "./components/RunningStrip";
import {SavedScene} from "./tunables";

/** id: entity id of the light group */
export type Zone = {id: string, name: string, lights: Array<string>};

export type SceneOfRoom = {scene: SavedScene, entityId?: string, lights: Array<string>};

export function isLightGroup(state: any): boolean {
    const attrs = state?.attributes ?? {};
    return !!attrs.is_hue_group || Array.isArray(attrs.entity_id) || Array.isArray(attrs.group_entities);
}

/** A group can be a zone: all of its lights are in the room, but not all lights of the room are in it. */
export const fitsRoom = (group: Array<string>, room: Array<string>): boolean =>
    group.length > 0 && group.length < room.length && group.every(id => room.includes(id));

/** The zone a scene belongs to: the smallest one with all of its lights; none = scene of the room. */
export function zoneOfScene(lights: Array<string>, zones: Array<Zone>): string | undefined {
    if (lights.length === 0) {
        return undefined;
    }
    return zones.filter(z => lights.every(id => z.lights.includes(id)))
        .sort((a, b) => a.lights.length - b.lights.length)[0]?.id;
}

/** The scene these lights show: one that runs on them, else the one activated last on any of them. */
export function activeSceneOn(
    hass: any, lights: Array<string>, scenes: Array<SceneOfRoom>, running: Array<RunningScene>
): string | undefined {
    const runs = scenes.find(({scene}) => running.some(r => r.parameters?.saved_scene_id === scene.id &&
        (r.parameters?.light_entity_ids ?? []).some((id: string) => lights.includes(id))));
    if (runs) {
        return runs.scene.id;
    }
    if (!lights.some(id => hass?.states?.[id]?.state === "on")) {
        return undefined;
    }
    let newest: string | undefined;
    let newestTime = 0;
    scenes.filter(s => s.lights.some(id => lights.includes(id))).forEach(({scene, entityId}) => {
        const time = Date.parse(hass?.states?.[entityId ?? ""]?.state ?? "") || 0;
        if (time > newestTime) {
            newestTime = time;
            newest = scene.id;
        }
    });
    return newest;
}
