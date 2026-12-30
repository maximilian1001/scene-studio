// Added by maximilian1001 (2026): which scene a room shows (from pages/ScenesPage.tsx by andrejem),
// shared by the scenes tab and the room view.

import {RunningScene} from "./components/RunningStrip";
import {SavedScene, entityAreaId} from "./tunables";

export const NO_ROOM = "__none__";

/** The scene activated last while a light of the room is on, or the one that runs dynamically. */
export function activeSceneId(
    hass: any, areaKey: string, scenes: Array<{scene: SavedScene, entityId?: string}>, running: Array<RunningScene>
): string | undefined {
    const inRoom = (r: RunningScene) =>
        (r.parameters?.light_entity_ids ?? []).some((e: string) => (entityAreaId(hass, e) ?? NO_ROOM) === areaKey);
    // the scene a running dynamic scene was started from (4.2); without it (started by a service
    // call) the first dynamic scene of the room with the same preset
    const runningHere = scenes.find(({scene}) => running.some(r => r.parameters?.saved_scene_id === scene.id && inRoom(r))) ??
        scenes.find(({scene}) => scene.dynamic && running.some(r => !r.parameters?.saved_scene_id &&
            (r.parameters?.preset_id === scene.preset_id || r.parameters?.preset_id === "music_" + scene.id) && inRoom(r)
        ));
    if (runningHere) {
        return runningHere.scene.id;
    }
    if (areaKey === NO_ROOM) {
        return undefined;
    }
    const anyOn = Object.keys(hass?.entities ?? {}).some(e =>
        e.startsWith("light.") && entityAreaId(hass, e) === areaKey && hass.states?.[e]?.state === "on"
    );
    if (!anyOn) {
        return undefined;
    }
    let newest: string | undefined;
    let newestTime = 0;
    scenes.forEach(({scene, entityId}) => {
        const time = Date.parse(hass?.states?.[entityId ?? ""]?.state ?? "") || 0;
        if (time > newestTime) {
            newestTime = time;
            newest = scene.id;
        }
    });
    return newest;
}
