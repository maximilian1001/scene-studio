// Added by maximilian1001 (2026): the rooms of the home with their light (overview), and one room with its
// scenes and lights. For using scenes and lights; the scene editor and arranging stay on the scenes tab.

import React, {useEffect, useMemo, useRef, useState} from "react";
import {Translate} from "../i18n";
import {NewTile, PresetTile} from "../components/PresetTile";
import HaIcon from "../components/hass/building_blocks/HaIcon";
import {RunningScene} from "../components/RunningStrip";
import {activeSceneId} from "../activeScene";
import {useLiveLights} from "../hooks/useLiveLights";
import {LiveLight, averagePct, canTakeLight, dimTogether, lightSurface, newSceneFromLight, ownColorsImage, roomColors, sceneWithLight} from "../roomLights";
import {DAYTIME_PRESET_ID, MUSIC_PRESET_ID, SavedScene, entityAreaId, newId, presetImage, sceneAreaId, sceneEntityId, stripRoomName} from "../tunables";
import {Dimmer, LampTile, Toggle} from "../components/room/Parts";
import {LightSheet} from "../components/room/LightSheet";
import {SaveLightDialog} from "../components/room/SaveLightDialog";
import {ZonesDialog} from "../components/room/ZonesDialog";
import {SceneOfRoom, Zone, activeSceneOn, fitsRoom, isLightGroup, zoneOfScene} from "../zones";

type Room = {id: string, name: string, icon: string, lights: Array<string>};

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

/** The single lights of a target: groups and Hue rooms are replaced by their lights. */
async function singleLights(hass: any, targets: any, exclude: Array<string> = []): Promise<Array<string>> {
    const result = await hass.callWS({type: "scene_studio/resolve_targets", targets, exclude, expand_groups: true});
    const ids: Array<string> = (result?.lights ?? []).map((l: any) => l.entity_id);
    // a Hue room whose lights are not all there stays a group: its lights are in the list as well
    const single = ids.filter(id => !hass.states?.[id]?.attributes?.is_hue_group);
    return single.length > 0 ? single : ids;
}

function useRooms(hass: any): Array<Room> | null {
    const [lights, setLights] = useState<{[areaId: string]: Array<string>} | null>(null);
    const hassRef = useRef(hass);
    hassRef.current = hass;
    // only areas that have a light at all; asked again when lights or areas change
    const key = useMemo(() => {
        const found: {[areaId: string]: Array<string>} = {};
        Object.keys(hass?.entities ?? {}).filter(e => e.startsWith("light.")).forEach(e => {
            const area = entityAreaId(hass, e);
            if (area) {
                (found[area] ??= []).push(e + (hass.states?.[e] ? "" : "?"));
            }
        });
        return JSON.stringify(Object.entries(found).sort(([a], [b]) => a.localeCompare(b)).map(([a, ids]) => [a, ids.sort()]));
    }, [hass?.entities, hass?.devices, Object.keys(hass?.states ?? {}).length]); // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => {
        let current = true;
        const areas: Array<string> = JSON.parse(key).map(([area]: [string]) => area);
        Promise.all(areas.map(async area => [area, await singleLights(hassRef.current, {area_id: [area]}).catch(() => [])] as const))
            .then(found => current && setLights(Object.fromEntries(found)));
        return () => {
            current = false;
        };
    }, [key]);

    return useMemo(() => lights && Object.entries(lights)
        .filter(([area, ids]) => ids.length > 0 && hass?.areas?.[area])
        .map(([area, ids]) => ({id: area, name: hass.areas[area].name, icon: hass.areas[area].icon ?? "mdi:sofa-outline", lights: ids}))
        .sort((a, b) => a.name.localeCompare(b.name)), [lights, hass?.areas]);
}

type RoomZones = {
    /** light groups that can be a zone of this room */
    groups: Array<Zone>,
    chosen: Array<Zone>,
    /** as stored, also while the scenes are still being looked up */
    ids: Array<string>,
    /** lights of the scenes, by scene id; empty while the room has no zones */
    sceneLights: {[id: string]: Array<string>},
    save: (ids: Array<string>) => Promise<void>
};

function useZones(hass: any, room: Room | undefined, scenes: Array<SavedScene>): RoomZones {
    const hassRef = useRef(hass);
    hassRef.current = hass;
    const [config, setConfig] = useState<{[areaId: string]: Array<string>}>({});
    const [groups, setGroups] = useState<{room: string, groups: Array<Zone>} | null>(null);
    const [sceneLights, setSceneLights] = useState<{[id: string]: Array<string>} | null>(null);

    useEffect(() => {
        hassRef.current.callWS({type: "scene_studio/get_zones"}).then((r: any) => setConfig(r?.zones ?? {})).catch(() => {/* no zones then */});
    }, []);

    const roomKey = room ? JSON.stringify([room.id, room.name, ...room.lights]) : "";
    const groupKey = room ? Object.keys(hass?.states ?? {}).filter(e => e.startsWith("light.") && isLightGroup(hass.states[e])).sort()
        .map(e => e + "=" + hass.states[e].attributes.friendly_name).join("|") : "";
    useEffect(() => {
        if (!room) {
            return;
        }
        let current = true;
        const ids = Object.keys(hassRef.current.states).filter(e => e.startsWith("light.") && isLightGroup(hassRef.current.states[e]));
        Promise.all(ids.map(async id => ({
            id,
            name: stripRoomName(hassRef.current.states[id].attributes.friendly_name ?? id, room.name),
            lights: await singleLights(hassRef.current, {entity_id: [id]}).catch(() => [])
        }))).then(found => current && setGroups({
            room: room.id,
            groups: found.filter(g => fitsRoom(g.lights, room.lights)).sort((a, b) => a.name.localeCompare(b.name))
        }));
        return () => {
            current = false;
        };
    }, [roomKey, groupKey]); // eslint-disable-line react-hooks/exhaustive-deps

    const fitting = groups && room && groups.room === room.id ? groups.groups : [];
    const chosen = room ? (config[room.id] ?? []).map(id => fitting.find(g => g.id === id)).filter((g): g is Zone => !!g) : [];
    const sceneKey = chosen.length > 0 ? JSON.stringify(scenes.map(s => [s.id, s.targets, s.exclude])) : "";
    useEffect(() => {
        let current = true;
        if (!sceneKey) {
            setSceneLights(null);
            return;
        }
        Promise.all(scenes.map(async s => [s.id, await singleLights(hassRef.current, s.targets, s.exclude ?? []).catch(() => [])] as const))
            .then(found => current && setSceneLights(Object.fromEntries(found)));
        return () => {
            current = false;
        };
    }, [sceneKey]); // eslint-disable-line react-hooks/exhaustive-deps

    return {
        groups: fitting,
        // shown once it is known which scene belongs where
        chosen: sceneLights ? chosen : [],
        ids: chosen.map(z => z.id),
        sceneLights: sceneLights ?? {},
        save: async (ids) => {
            const result = await hassRef.current.callWS({type: "scene_studio/set_zones", area_id: room!.id, groups: ids});
            setConfig(result?.zones ?? {});
        }
    };
}

const lampCount = (t: Translate, lights: Array<LiveLight>): string => {
    const on = lights.filter(l => l.on && l.available).length;
    return on === 0 ? t("rv_all_off") : on === lights.length ? t("rv_all_on") : t("rv_n_on", {n: on, all: lights.length});
};

export const RoomsPage: React.FunctionComponent<{
    hass: any,
    t: Translate,
    savedScenes: Array<SavedScene> | null,
    presetMap: {[id: string]: any},
    running: Array<RunningScene>,
    onActivate: (id: string) => void,
    onEdit: (scene: SavedScene) => void,
    onNew: (areaId?: string, group?: string) => void,
    onSaved: () => void,
    onRunningChanged: () => void
}> = ({hass, t, savedScenes, presetMap, running, onActivate, onEdit, onNew, onSaved, onRunningChanged}) => {
    const rooms = useRooms(hass);
    const live = useLiveLights(hass, () => running.length > 0 && onRunningChanged());
    const hassRef = useRef(hass);
    hassRef.current = hass;
    const isAdmin = !!hass?.user?.is_admin;
    const [openRoom, setOpenRoom] = useState<string | null>(null);
    const [lamp, setLamp] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);
    const [zoneId, setZoneId] = useState<string | null>(null);
    const [choosing, setChoosing] = useState(false);
    // the light was changed by hand since a scene was started or saved: offer to save it
    const [touched, setTouched] = useState<string | null>(null);
    const [toast, setToast] = useState<{text: string, key: number} | null>(null);
    const dimStart = useRef<Array<LiveLight>>([]);

    const room = rooms?.find(r => r.id === openRoom);
    // a room opens at its top; what scrolls (page or an element) depends on the version of Home Assistant
    const top = useRef<HTMLDivElement | null>(null);
    useEffect(() => {
        if (openRoom) {
            top.current?.scrollIntoView({block: "end"});
        }
    }, [openRoom]);

    // the back button of the phone leaves the room, not the panel
    useEffect(() => {
        const back = () => {
            setLamp(null);
            setSaving(false);
            setChoosing(false);
            setOpenRoom(null);
        };
        window.addEventListener("popstate", back);
        return () => window.removeEventListener("popstate", back);
    }, []);
    const enter = (id: string) => {
        window.history.pushState({sceneStudioRoom: id}, "");
        setOpenRoom(id);
        setZoneId(null);
        setTouched(null);
    };
    const leave = () => {
        if (window.history.state?.sceneStudioRoom) {
            window.history.back();
        } else {
            setOpenRoom(null);
        }
    };

    const scenes = useMemo(() => (savedScenes ?? [])
        .filter(scene => room && sceneAreaId(hass, scene) === room.id)
        .map(scene => ({scene, entityId: sceneEntityId(hass, scene.id)})), [savedScenes, room?.id, hass?.states, hass?.entities]); // eslint-disable-line react-hooks/exhaustive-deps

    const zones = useZones(hass, room, scenes.map(s => s.scene));
    const withLights: Array<SceneOfRoom> = scenes.map(s => ({...s, lights: zones.sceneLights[s.scene.id] ?? []}));
    const activeOf = (lights: Array<string>) => activeSceneOn(hass, lights, withLights, running);
    const zone = zones.chosen.find(z => z.id === zoneId);
    const activeId = !room ? undefined : zones.chosen.length > 0 ? activeOf((zone ?? room).lights) : activeSceneId(hass, room.id, scenes, running);
    const activeScene = scenes.find(s => s.scene.id === activeId)?.scene;

    // lights report the colors of a scene a little differently: those with the same color stay together
    useEffect(() => {
        if (activeScene?.light_colors) {
            live.expect(Object.keys(activeScene.light_colors), activeScene.light_colors, false);
        }
    }, [activeScene]); // eslint-disable-line react-hooks/exhaustive-deps

    if (rooms === null) {
        return <div className={"sp-empty"}/>;
    }
    if (rooms.length === 0) {
        return <div className={"sp-empty"}><p>{t("rv_no_rooms")}</p></div>;
    }

    /** switch and slider of a room, the same in the overview and in the room */
    const controls = (r: {id: string, name: string}, lights: Array<LiveLight>) => {
        const on = lights.some(l => l.on && l.available);
        const ids = lights.map(l => l.id);
        const touch = () => openRoom && setTouched(r.id);
        return {
            toggle: <Toggle
                on={on}
                label={r.name}
                disabled={!lights.some(l => l.available)}
                onChange={(value) => {
                    live.toggle(ids, value);
                    // off is no light worth saving
                    setTouched(null);
                }}
            />,
            dimmer: lights.some(l => l.dimmable && l.available) &&
                <Dimmer
                    value={averagePct(lights)}
                    label={`${r.name}: ${t("brightness")}`}
                    onStart={() => {
                        dimStart.current = live.get(ids);
                    }}
                    onChange={(value) => {
                        Object.entries(dimTogether(dimStart.current, value)).forEach(([id, pct]) => live.change(id, {pct}));
                    }}
                    onEnd={() => {
                        live.release(ids, "brightness");
                        touch();
                    }}
                />
        };
    };

    const surfaceOf = (lights: Array<LiveLight>) => {
        const colors = roomColors(lights);
        return colors.length > 0 ? lightSurface(colors, Math.max(30, averagePct(lights) || 100)) : undefined;
    };

    if (!room) {
        return (
            <div className={"sp-rooms"}>
                {rooms.map(r => {
                    const lights = live.get(r.lights);
                    const {toggle, dimmer} = controls(r, lights);
                    const surface = surfaceOf(lights);
                    return (
                        <div
                            key={r.id}
                            role={"button"}
                            tabIndex={0}
                            aria-label={r.name}
                            data-room-id={r.id}
                            className={"sp-roomcard" + (surface ? " on" : "")}
                            style={surface}
                            onClick={() => enter(r.id)}
                            onKeyDown={(e) => {
                                if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
                                    e.preventDefault();
                                    enter(r.id);
                                }
                            }}
                        >
                            <div className={"sp-roomcard-head"}>
                                <HaIcon icon={r.icon} size={28}/>
                                <span className={"sp-roomcard-text"}>
                                    <span className={"sp-roomcard-name"}>{r.name}</span>
                                    <span className={"sp-roomcard-sub"}>{lampCount(t, lights)}</span>
                                </span>
                                {toggle}
                            </div>
                            {dimmer}
                        </div>
                    );
                })}
            </div>
        );
    }

    // what the page is about: the room or one of its zones
    const place = zone ?? room;
    const lights = live.get(place.lights).sort((a, b) => a.name.localeCompare(b.name));
    const {toggle, dimmer} = controls(place, lights);
    const shownScenes = zones.chosen.length > 0 ? withLights.filter(s => zoneOfScene(s.lights, zones.chosen) === zone?.id) : scenes;
    // the light of a zone is not written into a scene of the whole room, nor the other way round
    const target = canTakeLight(activeScene) && shownScenes.some(s => s.scene.id === activeId) ? activeScene : undefined;
    const shortName = (scene: SavedScene) => stripRoomName(stripRoomName(scene.name, room.name), zones.chosen.find(z => z.id === zoneOfScene(zones.sceneLights[scene.id] ?? [], zones.chosen))?.name ?? "");
    const start = (id: string) => {
        const scene = savedScenes?.find(s => s.id === id);
        setTouched(null);
        // all lights of the room: what they were asked for before is over
        live.expect(zones.sceneLights[id] ?? room.lights, scene?.light_colors ?? {}, true);
        onActivate(id);
    };
    const changed = touched === place.id;
    const anyOn = lights.some(l => l.on && l.available);
    const say = (text: string) => setToast({text, key: Date.now()});

    const assignRoom = async (sceneId: string) => {
        for (let i = 0; isAdmin && i < 20; i++) {
            const id = sceneEntityId(hassRef.current, sceneId);
            if (id) {
                await hassRef.current.callWS({type: "config/entity_registry/update", entity_id: id, area_id: room.id});
                return;
            }
            await sleep(250);
        }
    };
    const save = async (payload: any, name: string) => {
        await hassRef.current.callService("scene_studio", "save_scene", payload);
        setTouched(null);
        onSaved();
        say(t("rv_saved", {name}));
    };
    const saveNew = async (name: string) => {
        await live.settle();
        const id = newId();
        await save(newSceneFromLight(hassRef.current.states, place.lights, id, name, live.get(place.lights)), name);
        await assignRoom(id).catch(() => {/* the scene is saved, only the room failed */});
        // it shows what the room shows: mark it as the active scene
        onActivate(id);
        onSaved();
    };
    const update = async (scene: SavedScene) => {
        await live.settle();
        const ids = await singleLights(hassRef.current, scene.targets, scene.exclude ?? []);
        await save(sceneWithLight(hassRef.current.states, scene, ids, live.get(ids)), scene.name);
    };

    return (
        <div className={"sp-room-page"}>
            <div ref={top} className={"sp-room-top"}/>
            <div className={"sp-roomcard sp-roomhead" + (anyOn ? " on" : "")} style={surfaceOf(lights)}>
                <div className={"sp-roomcard-head"}>
                    <button className={"sp-round"} aria-label={t("back")} title={t("back")} onClick={leave}><HaIcon icon={"mdi:arrow-left"} size={22}/></button>
                    <span className={"sp-roomcard-text"}>
                        <span className={"sp-roomcard-name"}>{zone ? `${room.name} · ${zone.name}` : room.name}</span>
                        <span className={"sp-roomcard-sub"}>{lampCount(t, lights)}</span>
                    </span>
                    {toggle}
                </div>
                {dimmer}
            </div>

            {
                (zones.chosen.length > 0 || (isAdmin && room.lights.length > 1)) &&
                <div className={"sp-zones"}>
                    {zones.chosen.length > 0 && [undefined, ...zones.chosen].map(z => {
                        const shows = scenes.find(s => s.scene.id === activeOf((z ?? room).lights))?.scene;
                        // for all: only a scene of the whole room
                        const name = shows && (z || !zoneOfScene(zones.sceneLights[shows.id] ?? [], zones.chosen)) ? shortName(shows) : "";
                        return (
                            <button
                                key={z?.id ?? "all"}
                                className={"sp-zone" + (z?.id === zone?.id ? " active" : "")}
                                aria-pressed={z?.id === zone?.id}
                                data-zone-id={z?.id ?? "all"}
                                onClick={() => setZoneId(z?.id ?? null)}
                            >
                                <span>{z?.name ?? t("rv_all")}</span>
                                {name && <span className={"sp-zone-scene"}>{name}</span>}
                            </button>
                        );
                    })}
                    {
                        isAdmin &&
                        <button className={"sp-zone sp-zones-edit"} aria-label={t("rv_zones")} title={t("rv_zones")} onClick={() => setChoosing(true)}>
                            <HaIcon icon={zones.chosen.length > 0 ? "mdi:pencil" : "mdi:select-group"} size={18}/>
                            {zones.chosen.length === 0 && <span>{t("rv_zones")}</span>}
                        </button>
                    }
                </div>
            }

            <section className={"sp-group"}>
                <div className={"sp-section-head"}>
                    <h3>{t("tab_scenes")}</h3>
                    {zone && activeScene && !shownScenes.some(s => s.scene.id === activeId) &&
                        <span className={"sp-secondary sp-small"}>{t("rv_room_scene", {name: shortName(activeScene)})}</span>}
                </div>
                {zone && shownScenes.length === 0 && <div className={"sp-secondary sp-small"}>{t("rv_no_zone_scenes")}</div>}
                <div className={"sp-grid small"}>
                    {shownScenes.map(({scene}) => (
                        <PresetTile
                            small
                            key={"scene_" + scene.id}
                            id={scene.id}
                            name={shortName(scene)}
                            title={scene.name}
                            imgSrc={ownColorsImage(scene) ?? presetImage(presetMap[scene.preset_id])}
                            onClick={start}
                            actionIcon={scene.id === activeId ? "mdi:pencil" : undefined}
                            actionLabel={t("edit")}
                            onActionClick={() => onEdit(scene)}
                            badge={scene.preset_id === MUSIC_PRESET_ID ? t("music_badge") : scene.preset_id === DAYTIME_PRESET_ID ? t("daytime_badge") : (scene.dynamic ? t("badge_dynamic") : undefined)}
                            badgeIcon={scene.preset_id === MUSIC_PRESET_ID ? "mdi:music-note" : scene.preset_id === DAYTIME_PRESET_ID ? "mdi:theme-light-dark" : undefined}
                            active={scene.id === activeId}
                        />
                    ))}
                    <NewTile small className={"sp-save-light-tile"} label={t("rv_save_light")} icon={"mdi:content-save-plus-outline"} onClick={() => setSaving(true)}/>
                    <NewTile small label={t("rv_from_preset")} icon={"mdi:palette-outline"} onClick={() => onNew(room.id, zone?.id)}/>
                </div>
            </section>

            <section className={"sp-group"}>
                <div className={"sp-section-head"}>
                    <h3>{t("rv_lights")}</h3>
                    <span className={"sp-secondary sp-small"}>{t("rv_lights_hint")}</span>
                </div>
                <div className={"sp-lamps"}>
                    {lights.map(light => (
                        <LampTile
                            key={light.id}
                            t={t}
                            light={light}
                            onTap={() => (light.dimmable ? setLamp(light.id) : live.toggle([light.id], !light.on))}
                            onToggle={(on) => {
                                live.toggle([light.id], on);
                                setTouched(place.id);
                            }}
                            onDim={(pct) => live.change(light.id, {pct})}
                            onDimEnd={() => {
                                live.release([light.id], "brightness");
                                setTouched(place.id);
                            }}
                        />
                    ))}
                </div>
            </section>

            {
                changed && !lamp && !saving &&
                <div className={"sp-changed"}>
                    <span className={"sp-grow"}>{t("rv_changed")}</span>
                    <button className={"sp-icon-btn"} aria-label={t("close")} onClick={() => setTouched(null)}><HaIcon icon={"mdi:close"} size={20}/></button>
                    <button className={"sp-btn primary sp-changed-save"} onClick={() => setSaving(true)}>{t("save")}</button>
                </div>
            }
            {
                lamp &&
                <LightSheet
                    key={lamp}
                    t={t}
                    room={place.name}
                    ids={lights.map(l => l.id)}
                    initial={lamp}
                    live={live}
                    onTouched={() => setTouched(place.id)}
                    onSave={() => setSaving(true)}
                    onClose={() => setLamp(null)}
                />
            }
            {
                saving &&
                <SaveLightDialog
                    t={t}
                    scene={target}
                    sceneName={target && shortName(target)}
                    suggestion={(zone ? `${room.name} ${zone.name}` : room.name) + " "}
                    onSaveNew={saveNew}
                    onUpdate={update}
                    onClose={() => setSaving(false)}
                />
            }
            {
                choosing &&
                <ZonesDialog
                    t={t}
                    room={room.name}
                    groups={zones.groups}
                    chosen={zones.ids}
                    lightName={(id) => hass.states[id]?.attributes?.friendly_name ?? id}
                    onSave={zones.save}
                    onClose={() => setChoosing(false)}
                />
            }
            {toast && <div key={toast.key} className={"sp-toast"} onAnimationEnd={() => setToast(null)}>{toast.text}</div>}
        </div>
    );
};
