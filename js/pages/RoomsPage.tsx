// Added by maximilian1001 (2026): the rooms of the home with their light (overview), and one room with its
// scenes and lights. For using scenes and lights; the scene editor stays on the scenes tab.

import React, {useEffect, useMemo, useRef, useState} from "react";
import {Translate} from "../i18n";
import {NewTile, PresetTile} from "../components/PresetTile";
import HaIcon from "../components/hass/building_blocks/HaIcon";
import {RunningScene} from "../components/RunningStrip";
import {activeSceneId} from "../activeScene";
import {useLiveLights} from "../hooks/useLiveLights";
import {useDragOrder} from "../hooks/useDragOrder";
import {OrderMode, RoomOrder, moveWithin, orderRooms} from "../roomOrder";
import {ArrangeRooms} from "../components/room/ArrangeRooms";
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
        .map(([area, ids]) => ({id: area, name: hass.areas[area].name, icon: hass.areas[area].icon ?? "mdi:sofa-outline", lights: ids})), [lights, hass?.areas]);
}

type RoomZones = {
    /** light groups that can be a zone of this room */
    groups: Array<Zone>,
    /** those chosen, in the order they were chosen */
    chosen: Array<Zone>
};

type Zones = {
    of: (room: Room | undefined) => RoomZones,
    /** lights of the scenes in rooms with zones, by scene id; null until they are known */
    sceneLights: {[id: string]: Array<string>} | null,
    save: (room: Room, ids: Array<string>) => Promise<void>
};

function useZones(hass: any, rooms: Array<Room>, scenesOf: (areaId: string) => Array<SavedScene>): Zones {
    const hassRef = useRef(hass);
    hassRef.current = hass;
    const [config, setConfig] = useState<{[areaId: string]: Array<string>}>({});
    const [members, setMembers] = useState<{[group: string]: Array<string>}>({});
    const [sceneLights, setSceneLights] = useState<{[id: string]: Array<string>} | null>(null);

    useEffect(() => {
        hassRef.current.callWS({type: "scene_studio/get_zones"}).then((r: any) => setConfig(r?.zones ?? {})).catch(() => {/* no zones then */});
    }, []);

    const groupKey = Object.keys(hass?.states ?? {}).filter(e => e.startsWith("light.") && isLightGroup(hass.states[e])).sort()
        .map(e => e + "=" + (hass.states[e].attributes.entity_id ?? hass.states[e].attributes.group_entities ?? "")).join("|");
    const roomKey = JSON.stringify(rooms.map(r => r.lights));
    useEffect(() => {
        let current = true;
        const ids = Object.keys(hassRef.current.states).filter(e => e.startsWith("light.") && isLightGroup(hassRef.current.states[e]));
        Promise.all(ids.map(async id => [id, await singleLights(hassRef.current, {entity_id: [id]}).catch(() => [])] as const))
            .then(found => current && setMembers(Object.fromEntries(found)));
        return () => {
            current = false;
        };
    }, [roomKey, groupKey]);

    const of = (room: Room | undefined): RoomZones => {
        if (!room) {
            return {groups: [], chosen: []};
        }
        const groups = Object.entries(members).filter(([, lights]) => fitsRoom(lights, room.lights))
            .map(([id, lights]) => ({id, lights, name: stripRoomName(hass.states?.[id]?.attributes?.friendly_name ?? id, room.name)}))
            .sort((a, b) => a.name.localeCompare(b.name));
        return {groups, chosen: (config[room.id] ?? []).map(id => groups.find(g => g.id === id)).filter((g): g is Zone => !!g)};
    };

    const scenes = rooms.filter(r => of(r).chosen.length > 0).flatMap(r => scenesOf(r.id));
    const sceneKey = scenes.length > 0 ? JSON.stringify(scenes.map(s => [s.id, s.targets, s.exclude])) : "";
    useEffect(() => {
        let current = true;
        Promise.all(scenes.map(async s => [s.id, await singleLights(hassRef.current, s.targets, s.exclude ?? []).catch(() => [])] as const))
            .then(found => current && setSceneLights(Object.fromEntries(found)));
        return () => {
            current = false;
        };
    }, [sceneKey]); // eslint-disable-line react-hooks/exhaustive-deps

    return {
        of,
        sceneLights,
        save: async (room, ids) => {
            const result = await hassRef.current.callWS({type: "scene_studio/set_zones", area_id: room.id, groups: ids});
            setConfig(result?.zones ?? {});
        }
    };
}

/** The order of the rooms and what changes it. In the mode "ha" the areas of Home Assistant are sorted themselves. */
function useRoomOrder(hass: any, onError: () => void) {
    const hassRef = useRef(hass);
    hassRef.current = hass;
    const [order, setOrder] = useState<RoomOrder | null>(null);
    // new order of the areas until Home Assistant reports it
    const [asked, setAsked] = useState<Array<string> | null>(null);
    const areaIds = Object.keys(hass?.areas ?? {});
    const areaKey = areaIds.join("|");
    const load = () => hassRef.current.callWS({type: "scene_studio/get_room_order"})
        .then((r: any) => setOrder({mode: r?.mode ?? "ha", order: r?.order ?? []}))
        .catch(() => setOrder({mode: "ha", order: []}));
    useEffect(() => {
        load();
    }, []); // eslint-disable-line react-hooks/exhaustive-deps
    useEffect(() => {
        setAsked(prev => (prev?.join("|") === areaKey ? null : prev));
    }, [areaKey]);
    const failed = () => {
        setAsked(null);
        load();
        onError();
    };
    return {
        order,
        areaIds: asked ?? areaIds,
        setMode: (mode: OrderMode, shown: Array<string>) => {
            // the first own order begins with what is shown
            const own = mode === "custom" && order && order.order.length === 0 ? shown : undefined;
            setOrder({mode, order: own ?? order?.order ?? []});
            hassRef.current.callWS({type: "scene_studio/set_room_order", mode, ...(own ? {order: own} : {})}).catch(failed);
        },
        move: (ids: Array<string>, done: boolean) => {
            if (order?.mode === "custom") {
                setOrder({mode: "custom", order: ids});
                if (done) {
                    hassRef.current.callWS({type: "scene_studio/set_room_order", mode: "custom", order: ids}).catch(failed);
                }
                return;
            }
            const all = moveWithin(asked ?? areaIds, ids);
            setAsked(all);
            if (done) {
                hassRef.current.callWS({type: "config/area_registry/reorder", area_ids: all}).catch(failed);
            }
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
    openRoom: string | null,
    onOpenRoom: (id: string) => void,
    onActivate: (id: string) => void,
    onEdit: (scene: SavedScene) => void,
    onNew: (areaId?: string, group?: string) => void,
    onSaved: () => void,
    onRunningChanged: () => void
}> = ({hass, t, savedScenes, presetMap, running, openRoom, onOpenRoom, onActivate, onEdit, onNew, onSaved, onRunningChanged}) => {
    const rooms = useRooms(hass);
    const live = useLiveLights(hass, () => running.length > 0 && onRunningChanged());
    const hassRef = useRef(hass);
    hassRef.current = hass;
    const isAdmin = !!hass?.user?.is_admin;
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

    // the back button of the phone leaves the room (see App) and closes what is open in it
    useEffect(() => {
        const back = () => {
            setLamp(null);
            setSaving(false);
            setChoosing(false);
            setSorting(false);
            setSceneIds(null);
        };
        window.addEventListener("popstate", back);
        return () => window.removeEventListener("popstate", back);
    }, []);
    const enter = (id: string, zone?: string) => {
        onOpenRoom(id);
        setZoneId(zone ?? null);
        setTouched(null);
    };

    // sorting the rooms, and the scenes of a room (their new order until it is stored)
    const [sorting, setSorting] = useState(false);
    const [sceneIds, setSceneIds] = useState<Array<string> | null>(null);
    const roomOrder = useRoomOrder(hass, () => setToast({text: t("ro_failed"), key: Date.now()}));
    const sceneDrag = useDragOrder(setSceneIds, (ids) => {
        hassRef.current.callWS({type: "scene_studio/set_scene_order", scene_ids: moveWithin((savedScenes ?? []).map(s => s.id), ids)})
            .then(onSaved)
            .catch(() => {
                setSceneIds(null);
                setToast({text: t("ro_failed"), key: Date.now()});
            });
    });

    const scenesByRoom = useMemo(() => {
        const found: {[areaId: string]: Array<{scene: SavedScene, entityId?: string}>} = {};
        (savedScenes ?? []).forEach(scene => {
            const area = sceneAreaId(hass, scene);
            if (area) {
                (found[area] ??= []).push({scene, entityId: sceneEntityId(hass, scene.id)});
            }
        });
        return found;
    }, [savedScenes, hass?.states, hass?.entities]); // eslint-disable-line react-hooks/exhaustive-deps
    const scenes = scenesByRoom[room?.id ?? ""] ?? [];

    const allZones = useZones(hass, rooms ?? [], (areaId) => (scenesByRoom[areaId] ?? []).map(s => s.scene));
    const lightsOfScenes = allZones.sceneLights ?? {};
    const withLightsOf = (list: typeof scenes): Array<SceneOfRoom> => list.map(s => ({...s, lights: lightsOfScenes[s.scene.id] ?? []}));
    const roomZones = allZones.of(room);
    // in the room zones are shown once it is known which scene belongs where
    const zones = {...roomZones, chosen: allZones.sceneLights ? roomZones.chosen : [], sceneLights: lightsOfScenes};
    const withLights = withLightsOf(scenes);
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

    if (rooms === null || roomOrder.order === null) {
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

    const toastView = toast && <div key={toast.key} className={"sp-toast"} onAnimationEnd={() => setToast(null)}>{toast.text}</div>;
    /** a card that opens something on a tap or with the keyboard */
    const opens = (label: string, onOpen: () => void) => ({
        role: "button",
        tabIndex: 0,
        "aria-label": label,
        onClick: onOpen,
        onKeyDown: (e: React.KeyboardEvent) => {
            if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
                e.preventDefault();
                onOpen();
            }
        }
    });

    if (!room) {
        const groups = orderRooms(rooms, roomOrder.order, roomOrder.areaIds, hass, t("ro_other"));
        if (sorting) {
            return (
                <>
                    <ArrangeRooms
                        t={t}
                        mode={roomOrder.order.mode}
                        groups={groups}
                        onMode={(mode) => roomOrder.setMode(mode, groups.flatMap(g => g.rooms.map(r => r.id)))}
                        onOrder={roomOrder.move}
                        onClose={() => setSorting(false)}
                    />
                    {toastView}
                </>
            );
        }
        const zoneCard = (r: Room, zone: Zone) => {
            const lights = live.get(zone.lights);
            const {toggle, dimmer} = controls({id: zone.id, name: `${r.name} ${zone.name}`}, lights);
            const surface = surfaceOf(lights);
            const roomScenes = withLightsOf(scenesByRoom[r.id] ?? []);
            const shows = roomScenes.find(s => s.scene.id === activeSceneOn(hass, zone.lights, roomScenes, running))?.scene;
            return (
                <div
                    key={zone.id}
                    {...opens(`${r.name} ${zone.name}`, () => enter(r.id, zone.id))}
                    data-overview-zone={zone.id}
                    className={"sp-zonecard" + (surface ? " on" : "")}
                    style={surface}
                >
                    <span className={"sp-zonecard-text"}>
                        <span className={"sp-zonecard-name"}>{zone.name}</span>
                        <span className={"sp-zonecard-sub"}>{shows ? stripRoomName(stripRoomName(shows.name, r.name), zone.name) : lampCount(t, lights)}</span>
                    </span>
                    <span className={"sp-zonecard-dim"}>{dimmer}</span>
                    {toggle}
                </div>
            );
        };
        return (
            <div className={"sp-overview"}>
                {groups.map((g, i) => (
                    <section key={g.key} className={"sp-group"}>
                        {
                            (g.name || (i === 0 && isAdmin && rooms.length > 1)) &&
                            <div className={"sp-floor-head"}>
                                <h3 className={"sp-floor"}>{g.name}</h3>
                                {
                                    i === 0 && isAdmin && rooms.length > 1 &&
                                    <button className={"sp-btn text sp-arrange sp-sort-rooms"} onClick={() => setSorting(true)}>
                                        <HaIcon icon={"mdi:sort"} size={18}/> {t("ro_sort")}
                                    </button>
                                }
                            </div>
                        }
                        <div className={"sp-rooms"}>
                            {g.rooms.map(r => {
                                const lights = live.get(r.lights);
                                const {toggle, dimmer} = controls(r, lights);
                                const surface = surfaceOf(lights);
                                const chosen = allZones.of(r).chosen;
                                return (
                                    <div key={r.id} className={"sp-room-with-zones"}>
                                        <div
                                            {...opens(r.name, () => enter(r.id))}
                                            data-room-id={r.id}
                                            className={"sp-roomcard" + (surface ? " on" : "")}
                                            style={surface}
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
                                        {chosen.length > 0 && <div className={"sp-zonecards"}>{chosen.map(z => zoneCard(r, z))}</div>}
                                    </div>
                                );
                            })}
                        </div>
                    </section>
                ))}
                {toastView}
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
    const arrangedScenes = sceneIds?.map(id => shownScenes.find(s => s.scene.id === id)).filter((s): s is typeof shownScenes[number] => !!s);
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
                                onClick={() => {
                                    setZoneId(z?.id ?? null);
                                    setSceneIds(null);
                                }}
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
                    {
                        isAdmin && shownScenes.length > 1 && (arrangedScenes ?
                            <button className={"sp-btn primary small sp-arrange-done"} onClick={() => setSceneIds(null)}>{t("done")}</button> :
                            <button className={"sp-btn text sp-arrange"} onClick={() => setSceneIds(shownScenes.map(s => s.scene.id))}>
                                <HaIcon icon={"mdi:drag-variant"} size={18}/> {t("arrange")}
                            </button>)
                    }
                </div>
                {arrangedScenes && <div className={"sp-secondary sp-small"}>{t("arrange_hint")}</div>}
                {zone && shownScenes.length === 0 && <div className={"sp-secondary sp-small"}>{t("rv_no_zone_scenes")}</div>}
                {
                    arrangedScenes &&
                    <div className={"sp-grid small arranging"}>
                        {arrangedScenes.map(({scene}) => (
                            <div
                                key={"arr_" + scene.id}
                                data-order-id={scene.id}
                                role={"button"}
                                tabIndex={0}
                                aria-label={t("ro_move", {name: shortName(scene)})}
                                className={"sp-drag" + (sceneDrag.dragged === scene.id ? " dragging" : "")}
                                {...sceneDrag.handle(scene.id, arrangedScenes.map(s => s.scene.id))}
                            >
                                <PresetTile small id={scene.id} name={shortName(scene)} imgSrc={ownColorsImage(scene) ?? presetImage(presetMap[scene.preset_id])}/>
                            </div>
                        ))}
                    </div>
                }
                <div className={"sp-grid small"} hidden={!!arrangedScenes}>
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
                    chosen={roomZones.chosen.map(z => z.id)}
                    lightName={(id) => hass.states[id]?.attributes?.friendly_name ?? id}
                    onSave={(ids) => allZones.save(room, ids)}
                    onClose={() => setChoosing(false)}
                />
            }
            {toastView}
        </div>
    );
};
