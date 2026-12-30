// The lights of the room view: dimming together, pins of the color wheel, saving the light as a scene.

import {afterEach, beforeEach, describe, expect, it, vi} from "vitest";
import {LightSender} from "./lightSender";
import {
    LiveLight, OWN_COLORS_PRESET_ID, ask, averagePct, canTakeLight, captureLights, changeAt, dimTogether, fitChange, newSceneFromLight,
    ownColorsImage, pinMates, pinsOf, pointOf, readLight, roomColors, sceneWithLight, stillShows, turnOnData, xyToHs
} from "./roomLights";

const state = (value: string, attributes: any = {}) => ({state: value, attributes: {supported_color_modes: ["color_temp", "xy"], ...attributes}});
const colored = (hs: [number, number], brightness = 255, xy = [0.5, 0.4]) => state("on", {color_mode: "xy", hs_color: hs, xy_color: xy, brightness});
const STATES: any = {
    "light.cube": colored([30, 80], 128),
    "light.clamp": colored([30.5, 80], 255),
    "light.white": state("on", {color_mode: "color_temp", color_temp_kelvin: 2700, brightness: 51, hs_color: [28, 65], xy_color: [0.46, 0.41]}),
    "light.off": state("off", {brightness: null, color_mode: null}),
    "light.gone": state("unavailable"),
    "light.plug": {state: "on", attributes: {supported_color_modes: ["onoff"], color_mode: "onoff"}},
    "light.oil": {state: "on", attributes: {supported_color_modes: ["brightness"], color_mode: "brightness", brightness: 26}}
};
const IDS = Object.keys(STATES);
const lights = (ids = IDS): Array<LiveLight> => ids.map(id => readLight(STATES[id], id));

describe("dimming together", () => {
    it("keeps the proportions, down and up", () => {
        const start = lights(["light.cube", "light.clamp"]);   // 50 % and 100 %
        expect(averagePct(start)).toBe(75);
        expect(dimTogether(start, 30)).toEqual({"light.cube": 20, "light.clamp": 40});
        expect(dimTogether(start, 100)).toEqual({"light.cube": 100, "light.clamp": 100});
        expect(dimTogether(start, 0)).toEqual({"light.cube": 1, "light.clamp": 1});
    });

    it("leaves lights that are off, gone or cannot be dimmed; all off: all go on", () => {
        expect(Object.keys(dimTogether(lights(), 50)).sort()).toEqual(["light.clamp", "light.cube", "light.oil", "light.white"]);
        expect(dimTogether(lights(["light.off", "light.gone"]), 40)).toEqual({"light.off": 40});
    });
});

describe("color wheel", () => {
    it("finds the color under a place and the place of a color again", () => {
        [[0, 100], [90, 50], [200, 75], [359, 10]].forEach(([h, s]) => {
            const {hs} = changeAt("color", pointOf({...lights(["light.cube"])[0], hs: [h, s]}));
            expect(hs![0]).toBeCloseTo(h, 0);
            expect(hs![1]).toBeCloseTo(s, 0);
        });
        [2000, 2700, 4000, 6500].forEach(kelvin => {
            const back = changeAt("white", pointOf({...lights(["light.white"])[0], kelvin})).kelvin!;
            expect(Math.abs(back - kelvin)).toBeLessThan(5);
        });
        expect(changeAt("color", {x: 3, y: 0}).hs).toEqual([90, 100]);   // outside: the edge
    });

    it("puts lights with the same color on one pin", () => {
        expect(pinsOf(lights(), "color").map(p => p.lights.map(l => l.id))).toEqual([["light.cube", "light.clamp"]]);
        expect(pinsOf(lights(), "white").map(p => p.lights.map(l => l.id))).toEqual([["light.white"]]);
        expect(pinMates(lights(), "light.clamp")).toEqual(["light.cube", "light.clamp"]);
        expect(pinMates(lights(), "light.off")).toEqual(["light.off"]);
    });

    it("gives lights only what they can show", () => {
        const [white] = [readLight(state("on", {supported_color_modes: ["color_temp"], min_color_temp_kelvin: 2200, max_color_temp_kelvin: 4000}), "light.w")];
        expect(fitChange(white, {hs: [10, 100]})).toBeNull();
        expect(fitChange(white, {kelvin: 6000})).toEqual({kelvin: 4000});
        const color = readLight(state("on", {supported_color_modes: ["hs"]}), "light.c");
        expect(fitChange(color, {kelvin: 2700})!.hs![0]).toBeGreaterThan(20);
        expect(fitChange(lights(["light.oil"])[0], {kelvin: 2700})).toBeNull();
    });

    it("always sends the brightness along", () => {
        expect(turnOnData(lights(["light.cube"])[0], {hs: [1, 2]})).toEqual({brightness_pct: 50, hs_color: [1, 2]});
        expect(turnOnData(lights(["light.off"])[0], {hs: [1, 2]})).toEqual({hs_color: [1, 2]});
        expect(turnOnData(lights(["light.plug"])[0], {pct: 40})).toEqual({});
    });

    it("shows a change at once", () => {
        const light = readLight(STATES["light.white"], "light.white", {hs: [120, 100], pct: 9});
        expect([light.mode, light.hs, light.pct]).toEqual(["color", [120, 100], 9]);
        expect(roomColors([light])).toEqual([[0, 255, 0]]);
    });
});

describe("saving the light", () => {
    it("keeps color and brightness of every light", () => {
        expect(captureLights(STATES, IDS)).toEqual({
            light_colors: {"light.cube": {x: 0.5, y: 0.4}, "light.clamp": {x: 0.5, y: 0.4}, "light.white": {kelvin: 2700}},
            light_brightness: {"light.cube": 50, "light.clamp": 100, "light.white": 20, "light.off": 0, "light.oil": 10},
            light_power: {"light.plug": "on"}
        });
    });

    it("keeps an effect that runs, not the names for none", () => {
        const states = {a: colored([1, 1]), b: colored([1, 1])};
        states.a.attributes.effect = "candle";
        states.b.attributes.effect = "off";
        expect(captureLights(states, ["a", "b"]).light_effects).toEqual({a: "candle"});
    });

    it("makes a new scene without lights that cannot be reached", () => {
        const scene = newSceneFromLight(STATES, IDS, "id", "Evening");
        expect(scene.preset_id).toBe(OWN_COLORS_PRESET_ID);
        expect(scene.targets.entity_id).toEqual(IDS.filter(id => id !== "light.gone"));
    });

    it("updates a scene: picture and settings stay, unreachable lights keep their values", () => {
        const scene: any = {
            id: "s", name: "Relax", preset_id: "p", dynamic: false, targets: {area_id: "living"}, exclude: ["light.tv"], order: 3, spatial: {direction: 0},
            light_brightness: {"light.gone": 33, "light.cube": 5}, light_colors: {"light.gone": {kelvin: 3000}}
        };
        const saved = sceneWithLight(STATES, scene, ["light.cube", "light.gone"]);
        expect(saved).toEqual({
            id: "s", name: "Relax", preset_id: "p", dynamic: false, exclude: ["light.tv"], targets: {entity_id: ["light.cube", "light.gone"]},
            light_brightness: {"light.gone": 33, "light.cube": 50}, light_colors: {"light.gone": {kelvin: 3000}, "light.cube": {x: 0.5, y: 0.4}}
        });
        expect([canTakeLight(scene), canTakeLight({...scene, dynamic: true}), canTakeLight(undefined)]).toEqual([true, false, false]);
    });

    it("draws a picture only for scenes made of own colors", () => {
        expect(ownColorsImage({preset_id: "p"} as any)).toBeUndefined();
        expect(ownColorsImage({preset_id: OWN_COLORS_PRESET_ID, light_colors: {a: {kelvin: 2700}, b: {x: 0.2, y: 0.1}}} as any)).toMatch(/^data:image\/svg\+xml,/);
    });
});

describe("LightSender", () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });
    afterEach(() => {
        vi.useRealTimers();
    });

    it("sends the first change at once, then only the newest per light, not faster than the gap", async () => {
        const sent: Array<[string, any]> = [];
        const sender = new LightSender(async (id, data) => sent.push([id, data]), () => "hue");
        for (let i = 1; i <= 50; i++) {
            sender.push("a", {brightness_pct: i});
            sender.push("b", {brightness_pct: i});
        }
        expect(sent).toEqual([["a", {brightness_pct: 1}]]);
        await vi.advanceTimersByTimeAsync(1000);
        // b waited first with its newest value, then the last value of a
        expect(sent.slice(1)).toEqual([["b", {brightness_pct: 50}], ["a", {brightness_pct: 50}]]);
    });

    it("waits while the bridge is stuck and keeps going after an error", async () => {
        const waiting: Array<() => void> = [];
        const sender = new LightSender(() => new Promise((_, reject) => waiting.push(() => reject(new Error("busy")))), () => "hue");
        ["a", "b", "c", "d", "e"].forEach(id => sender.push(id, {brightness_pct: 1}));
        await vi.advanceTimersByTimeAsync(5000);
        expect(waiting.length).toBe(3);
        waiting[0]();
        await vi.advanceTimersByTimeAsync(200);
        expect(waiting.length).toBe(4);
    });

    it("a new color replaces a white tone that waits, the brightness stays", async () => {
        const sent: Array<any> = [];
        const sender = new LightSender(async (_, data) => sent.push(data), () => "");
        sender.push("a", {brightness_pct: 1});
        sender.push("a", {brightness_pct: 7, color_temp_kelvin: 2700});
        sender.push("a", {hs_color: [1, 2]});
        await vi.advanceTimersByTimeAsync(500);
        expect(sent[1]).toEqual({brightness_pct: 7, hs_color: [1, 2]});
    });
});

describe("lights that report another color than they were asked for", () => {
    const at = (hs: [number, number]) => readLight(colored(hs), "light.cube");
    it("still shows what it was asked for, until it changes", () => {
        const asked = ask({hs: [120, 90]}, {hs: [120, 90]}, 0.45);
        expect(stillShows(at([30, 80]), asked)).toBe(false);   // not there yet
        expect(stillShows(at([128, 80]), asked)).toBe(true);
        expect(stillShows(at([128, 81]), asked)).toBe(true);
        expect(stillShows(at([140, 80]), asked)).toBe(false);  // changed from elsewhere
        expect(stillShows(readLight(STATES["light.white"], "light.white"), asked)).toBe(false);
    });
    it("saves one color for lights that share a pin", () => {
        const states = {"light.a": colored([120, 80], 255, [0.3, 0.5]), "light.b": colored([128, 90], 255, [0.2, 0.7])};
        const shown = Object.entries(states).map(([id, s]) => readLight(s, id, {hs: [120, 90]}));
        const same = {x: 0.2, y: 0.7};
        expect(captureLights(states, Object.keys(states), shown).light_colors).toEqual({"light.a": same, "light.b": same});
    });
});

describe("xy to hue and saturation", () => {
    it("gives what Home Assistant reports", () => {
        ([[0.6, 0.33, 9.886, 69.02], [0.25, 0.12, 266.932, 69.02], [0.25, 0.6, 109.5, 62.745]]).forEach(([x, y, h, s]) => {
            const [hue, sat] = xyToHs({x, y});
            expect(Math.abs(hue - h)).toBeLessThan(1);
            expect(Math.abs(sat - s)).toBeLessThan(1);
        });
    });
});
