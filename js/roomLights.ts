// Added by maximilian1001 (2026): the lights of a room as the room view shows them, and what is sent when
// they are changed by hand. No React here (tests: roomLights.test.ts).

import {RGB, XY, hsvToRgb, kelvinToXy, rgbToHex, rgbToHsv, xyToRgb} from "./palette";
import {MUSIC_PRESET_ID, DAYTIME_PRESET_ID, SavedScene} from "./tunables";

/** Built-in preset of scenes saved from the light in the room (const.py: OWN_COLORS_PRESET_ID). */
export const OWN_COLORS_PRESET_ID = "7c2e9a54-0d1b-4f6e-a3c8-5b9d1e7f2a60";

export const KELVIN_MIN = 2000;
export const KELVIN_MAX = 6500;

/** Own color of a light in a scene: a color (CIE xy) or a white tone. */
export type OwnColor = {x: number, y: number} | {kelvin: number};

export type LiveLight = {
    id: string,
    name: string,
    icon?: string,
    available: boolean,
    on: boolean,
    /** brightness 1-100 while the light is on, else 0 */
    pct: number,
    dimmable: boolean,
    /** can show colors / white tones */
    color: boolean,
    white: boolean,
    mode: "color" | "white",
    /** hue 0-360, saturation 0-100 */
    hs: [number, number],
    kelvin: number,
    minKelvin: number,
    maxKelvin: number
};

/** A change made by hand, shown at once until Home Assistant reports it. */
export type LightChange = {on?: boolean, pct?: number, hs?: [number, number], kelvin?: number};

const COLOR_MODES = ["hs", "xy", "rgb", "rgbw", "rgbww"];
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

export function readLight(state: any, id: string, change?: LightChange): LiveLight {
    const attrs = state?.attributes ?? {};
    const modes: Array<string> = attrs.supported_color_modes ?? [];
    const color = modes.some(m => COLOR_MODES.includes(m));
    const white = modes.includes("color_temp");
    const on = change?.on ?? state?.state === "on";
    const dimmable = modes.some(m => m !== "onoff");
    const pct = change?.pct ?? (typeof attrs.brightness === "number" ? Math.max(1, Math.round(attrs.brightness * 100 / 255)) : 100);
    let mode: "color" | "white" = color && COLOR_MODES.includes(attrs.color_mode) ? "color" : "white";
    if (change?.hs) {
        mode = "color";
    } else if (change?.kelvin) {
        mode = "white";
    }
    const hs = change?.hs ?? (Array.isArray(attrs.hs_color) ? [attrs.hs_color[0], attrs.hs_color[1]] as [number, number] : [35, 45] as [number, number]);
    return {
        id,
        name: attrs.friendly_name ?? id,
        icon: attrs.icon,
        available: !!state && state.state !== "unavailable" && state.state !== "unknown",
        on,
        pct: on ? pct : 0,
        dimmable,
        color,
        white,
        mode,
        hs,
        kelvin: change?.kelvin ?? attrs.color_temp_kelvin ?? 2700,
        minKelvin: attrs.min_color_temp_kelvin ?? KELVIN_MIN,
        maxKelvin: attrs.max_color_temp_kelvin ?? KELVIN_MAX
    };
}

export const kelvinRgb = (kelvin: number): RGB => xyToRgb(kelvinToXy(clamp(kelvin, KELVIN_MIN, KELVIN_MAX)));

/** Hue and saturation of an xy color with the wide gamut Home Assistant uses (color_xy_to_hs), not that of the screen. */
export const xyToHs = ({x, y}: XY): [number, number] => {
    const X = x / y;
    const Z = (1 - x - y) / y;
    const rgb = [
        X * 1.656492 - 0.354851 - Z * 0.255038,
        -X * 0.707196 + 1.655397 + Z * 0.036152,
        X * 0.051713 - 0.121364 + Z * 1.011530
    ].map(v => (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055)).map(v => Math.max(0, v));
    const max = Math.max(...rgb, 1e-6);
    const [h, s] = rgbToHsv(rgb.map(v => v / max * 255) as RGB);
    return [Math.round(h * 10) / 10, Math.round(s * 1000) / 10];
};

/** Color of a light on the screen, at full brightness. */
export function lightRgb(light: LiveLight): RGB {
    return light.mode === "color" ? hsvToRgb([light.hs[0] % 360, light.hs[1] / 100, 1]) : kelvinRgb(light.kelvin);
}

export const mix = (a: RGB, b: RGB, part: number): RGB =>
    a.map((v, i) => Math.round(v + (b[i] - v) * part)) as RGB;

const luminance = ([r, g, b]: RGB) => (0.299 * r + 0.587 * g + 0.114 * b) / 255;

/** Background and text color of a surface that shows this light: darker with less brightness. */
export function lightSurface(colors: Array<RGB>, pct: number): {background: string, color: string} {
    const dim = 0.5 * (1 - clamp(pct, 0, 100) / 100);
    const top = colors.map(c => mix(c, [0, 0, 0], dim));
    const average = top.reduce((sum, c) => sum.map((v, i) => v + c[i] / top.length) as RGB, [0, 0, 0] as RGB);
    const gradient = top.length > 1 ? top.map(rgbToHex).join(", ") : `${rgbToHex(top[0])}, ${rgbToHex(top[0])}`;
    return {
        background: `linear-gradient(180deg, rgba(0,0,0,0) 25%, rgba(0,0,0,.38)), linear-gradient(100deg, ${gradient})`,
        color: luminance(average) > 0.62 ? "#26221c" : "#fff"
    };
}

/** Up to four different colors of the lights that are on, by hue. */
export function roomColors(lights: Array<LiveLight>): Array<RGB> {
    const colors: Array<RGB> = [];
    lights.filter(l => l.on && l.available).map(lightRgb).forEach(c => {
        if (!colors.some(o => Math.hypot(o[0] - c[0], o[1] - c[1], o[2] - c[2]) < 40)) {
            colors.push(c);
        }
    });
    return colors.sort((a, b) => rgbToHsv(a)[0] - rgbToHsv(b)[0]).slice(0, 4);
}

/** Brightness of several lights: the average of those that are on. */
export function averagePct(lights: Array<LiveLight>): number {
    const on = lights.filter(l => l.on && l.dimmable && l.available);
    return on.length === 0 ? 0 : Math.round(on.reduce((sum, l) => sum + l.pct, 0) / on.length);
}

/**
 * Dim several lights together: the differences between them stay in proportion. ``start`` are the
 * lights when the slider was taken. Only lights that are on change; when all are off, all go on.
 */
export function dimTogether(start: Array<LiveLight>, target: number): {[id: string]: number} {
    const dimmable = start.filter(l => l.dimmable && l.available);
    const on = dimmable.filter(l => l.on);
    const goal = clamp(Math.round(target), 1, 100);
    if (on.length === 0) {
        return Object.fromEntries(dimmable.map(l => [l.id, goal]));
    }
    const average = on.reduce((sum, l) => sum + l.pct, 0) / on.length;
    return Object.fromEntries(on.map(l => {
        const next = goal >= average ?
            (average >= 100 ? 100 : l.pct + (100 - l.pct) * (goal - average) / (100 - average)) :
            l.pct * goal / average;
        return [l.id, clamp(Math.round(next), 1, 100)];
    }));
}

// ---- color wheel: positions are -1..1 from the center of the disc ----

export type Point = {x: number, y: number};
export type WheelTab = "color" | "white";

const mired = (kelvin: number) => 1e6 / kelvin;
const MIRED_WARM = mired(KELVIN_MIN);
const MIRED_COOL = mired(KELVIN_MAX);
/** the white tones fill the disc from top (warm) to bottom (cool), a bit away from the edge */
const WHITE_SPAN = 0.94;

export function pointOf(light: LiveLight): Point {
    if (light.mode === "color") {
        const angle = light.hs[0] * Math.PI / 180;
        const radius = clamp(light.hs[1], 0, 100) / 100;
        return {x: Math.sin(angle) * radius, y: -Math.cos(angle) * radius};
    }
    const part = (MIRED_WARM - mired(clamp(light.kelvin, KELVIN_MIN, KELVIN_MAX))) / (MIRED_WARM - MIRED_COOL);
    return {x: 0, y: (part * 2 - 1) * WHITE_SPAN};
}

export function changeAt(tab: WheelTab, {x, y}: Point): LightChange {
    if (tab === "color") {
        const hue = (Math.atan2(x, -y) * 180 / Math.PI + 360) % 360;
        return {hs: [Math.round(hue * 10) / 10, Math.round(Math.min(1, Math.hypot(x, y)) * 1000) / 10]};
    }
    const part = (clamp(y, -WHITE_SPAN, WHITE_SPAN) / WHITE_SPAN + 1) / 2;
    return {kelvin: Math.round(1e6 / (MIRED_WARM - part * (MIRED_WARM - MIRED_COOL)))};
}

export type Pin = {key: string, point: Point, lights: Array<LiveLight>};

/** closer than this, lights share one pin */
export const PIN_DISTANCE = 0.05;

/** Lights at (almost) the same place of the disc are one pin and move together. */
export function pinsOf(lights: Array<LiveLight>, tab: WheelTab): Array<Pin> {
    const pins: Array<Pin> = [];
    lights.filter(l => l.available && l.on && l.mode === tab && (l.color || l.white)).forEach(light => {
        const point = pointOf(light);
        const near = pins.find(p => Math.hypot(p.point.x - point.x, p.point.y - point.y) < PIN_DISTANCE);
        if (near) {
            near.lights.push(light);
        } else {
            pins.push({key: light.id, point, lights: [light]});
        }
    });
    return pins;
}

/** The lights that share the pin of this light. */
export function pinMates(lights: Array<LiveLight>, id: string): Array<string> {
    const light = lights.find(l => l.id === id);
    const pin = light && pinsOf(lights, light.mode).find(p => p.lights.some(l => l.id === id));
    return pin ? pin.lights.map(l => l.id) : [id];
}

/** What a light can show of a color: lights without color or white tones get the nearest they have. */
export function fitChange(light: LiveLight, change: LightChange): LightChange | null {
    if (change.hs) {
        return light.color ? change : null;
    }
    if (change.kelvin) {
        if (light.white) {
            return {kelvin: clamp(change.kelvin, light.minKelvin, light.maxKelvin)};
        }
        if (light.color) {
            const [h, s] = rgbToHsv(kelvinRgb(change.kelvin));
            return {hs: [Math.round(h * 10) / 10, Math.round(s * 1000) / 10]};
        }
        return null;
    }
    return change;
}

/** Data of light.turn_on. The brightness is always sent along: some lights (Matter) fade in slowly without it. */
export function turnOnData(light: LiveLight, change: LightChange): any {
    const pct = change.pct ?? (light.on ? light.pct : undefined);
    return {
        ...(light.dimmable && pct ? {brightness_pct: pct} : {}),
        ...(change.hs ? {hs_color: change.hs} : {}),
        ...(change.kelvin ? {color_temp_kelvin: change.kelvin} : {})
    };
}

// ---- lights report another color than the one they were asked for (gamut, rounding) ----

/** What a light was asked to show; ``best``: how close its report came so far, ``limit``: how far off it may be. */
export type Asked = {show: LightChange, sent: LightChange, best: number, limit: number};

const colorOnly = (c: LightChange): LightChange => (c.hs ? {hs: c.hs} : {kelvin: c.kelvin});

export const ask = (show: LightChange, sent: LightChange, limit: number): Asked =>
    ({show: colorOnly(show), sent: colorOnly(sent), best: Infinity, limit});

/**
 * The light still shows what it was asked for, within what this light can do. Two lights set to the same
 * color stay together then, although each of them reports it a little differently.
 */
export function stillShows(light: LiveLight, asked: Asked): boolean {
    if (!light.on || !light.available || light.mode !== (asked.sent.hs ? "color" : "white")) {
        return false;
    }
    const is = pointOf(light);
    const want = pointOf({...light, ...asked.sent} as LiveLight);
    const off = Math.hypot(is.x - want.x, is.y - want.y);
    if (off > asked.limit || off > asked.best + 0.04) {
        return false;
    }
    asked.best = Math.min(asked.best, off);
    return true;
}

/** Own color of a scene as a change of a light. */
export const ownColorChange = (c: OwnColor): LightChange => ("kelvin" in c ? {kelvin: c.kelvin} : {hs: xyToHs(c)});

// ---- saving the light in the room as a scene ----

const NO_EFFECT = ["off", "none", "solid"];

/** What the lights show now, as settings of a scene: every light with its own color and brightness. */
export function captureLights(states: any, ids: Array<string>, shown: Array<LiveLight> = []): any {
    const captured = {
        light_colors: {} as {[id: string]: OwnColor},
        light_brightness: {} as {[id: string]: number},
        light_power: {} as {[id: string]: "on" | "off"},
        light_effects: {} as {[id: string]: string}
    };
    ids.forEach(id => {
        const attrs = states?.[id]?.attributes ?? {};
        const light = readLight(states?.[id], id);
        if (!light.available) {
            return;
        }
        if (!light.dimmable) {
            captured.light_power[id] = light.on ? "on" : "off";
            return;
        }
        captured.light_brightness[id] = light.pct;
        if (!light.on) {
            return;
        }
        if (light.mode === "color" && Array.isArray(attrs.xy_color)) {
            captured.light_colors[id] = {x: attrs.xy_color[0], y: Math.max(0.001, attrs.xy_color[1])};
        } else if (light.white && attrs.color_temp_kelvin) {
            captured.light_colors[id] = {kelvin: Math.round(attrs.color_temp_kelvin)};
        }
        if (typeof attrs.effect === "string" && attrs.effect && !NO_EFFECT.includes(attrs.effect.toLowerCase())) {
            captured.light_effects[id] = attrs.effect;
        }
    });
    // lights that share a pin get the same color in the scene, the strongest one any of them reports
    (["color", "white"] as const).forEach(tab => pinsOf(shown, tab).filter(p => p.lights.length > 1).forEach(pin => {
        const members = pin.lights.filter(l => captured.light_colors[l.id]);
        const strongest = members.filter(l => "x" in captured.light_colors[l.id])
            .sort((a, b) => readLight(states[b.id], b.id).hs[1] - readLight(states[a.id], a.id).hs[1])[0];
        const same = tab === "white" ? {kelvin: Math.round(pin.lights[0].kelvin)} : strongest && captured.light_colors[strongest.id];
        if (same) {
            members.forEach(l => {
                captured.light_colors[l.id] = same;
            });
        }
    }));
    return Object.fromEntries(Object.entries(captured).filter(([, values]) => Object.keys(values).length > 0));
}

/** The light in the room can be written into this scene: not if its colors come from somewhere else. */
export const canTakeLight = (scene: SavedScene | undefined): scene is SavedScene =>
    !!scene && !scene.dynamic && !scene.music && ![MUSIC_PRESET_ID, DAYTIME_PRESET_ID].includes(scene.preset_id);

const SCENE_KEYS = [
    "id", "name", "dynamic", "preset_id", "brightness", "transition", "shuffle", "smart_shuffle", "exclude", "optional",
    "saturation", "brighten_deep", "lighten_deep", "gradient", "skip_cycle"
];

/** save_scene for a new scene from the light in the room. Lights that are not available are left out. */
export function newSceneFromLight(states: any, ids: Array<string>, id: string, name: string, shown?: Array<LiveLight>): any {
    const available = ids.filter(e => readLight(states?.[e], e).available);
    return {
        id, name, dynamic: false, preset_id: OWN_COLORS_PRESET_ID, targets: {entity_id: available},
        ...captureLights(states, available, shown)
    };
}

/** save_scene that keeps the scene (name, picture, lights it controls) and gives it the light in the room. */
export function sceneWithLight(states: any, scene: SavedScene, ids: Array<string>, shown?: Array<LiveLight>): any {
    const kept = Object.fromEntries(SCENE_KEYS.filter(k => scene[k] !== undefined && scene[k] !== null).map(k => [k, scene[k]]));
    const now = captureLights(states, ids, shown);
    // lights that cannot be reached right now keep what the scene had for them
    const keep = (key: string) => {
        const old = Object.fromEntries(Object.entries(scene[key] ?? {}).filter(([e]) => !readLight(states?.[e], e).available));
        const merged = {...old, ...(now[key] ?? {})};
        return Object.keys(merged).length > 0 ? {[key]: merged} : {};
    };
    return {
        ...kept,
        targets: {entity_id: ids},
        ...keep("light_colors"), ...keep("light_brightness"), ...keep("light_power"), ...keep("light_effects")
    };
}

/** Picture of a scene made of own colors: a soft gradient of them (data URL). */
export function ownColorsImage(scene: Pick<SavedScene, "preset_id" | string>): string | undefined {
    if (scene.preset_id !== OWN_COLORS_PRESET_ID) {
        return undefined;
    }
    const colors = Object.entries<OwnColor>(scene.light_colors ?? {})
        .filter(([id]) => scene.light_brightness?.[id] !== 0)
        .map(([, c]) => ("kelvin" in c ? kelvinRgb(c.kelvin) : xyToRgb(c)))
        .sort((a, b) => rgbToHsv(a)[0] - rgbToHsv(b)[0]);
    const different = colors.filter((c, i) => colors.findIndex(o => Math.hypot(o[0] - c[0], o[1] - c[1], o[2] - c[2]) < 30) === i).slice(0, 6);
    const shown = different.length > 0 ? different : [kelvinRgb(2700)];
    const stops = (shown.length > 1 ? shown : [shown[0], mix(shown[0], [0, 0, 0], 0.35)])
        .map((c, i, all) => `<stop offset="${Math.round(i * 100 / (all.length - 1))}%" stop-color="${rgbToHex(c)}"/>`).join("");
    return "data:image/svg+xml," + encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 100" preserveAspectRatio="none"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">${stops}</linearGradient></defs><rect width="160" height="100" fill="url(#g)"/></svg>`);
}
