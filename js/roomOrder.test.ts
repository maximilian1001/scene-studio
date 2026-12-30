// Added by maximilian1001 (2026)
import {describe, expect, it} from "vitest";
import {moveTo, moveWithin, orderRooms} from "./roomOrder";

const rooms = ["bed", "kitchen", "living", "shed"].map(id => ({id}));
const hass = {
    floors: {low: {floor_id: "low", name: "Low"}, up: {floor_id: "up", name: "Up"}, cellar: {floor_id: "cellar", name: "Cellar"}},
    areas: {kitchen: {floor_id: "low"}, bed: {floor_id: "up"}, living: {floor_id: "low"}, shed: {}}
};
const areaIds = ["kitchen", "bed", "wc", "living", "shed"];
const ids = (mode: "ha" | "custom", order: Array<string> = [], h: any = hass) =>
    orderRooms(rooms, {mode, order}, areaIds, h, "Other").map(g => [g.name, g.rooms.map(r => r.id)]);

describe("order of the rooms", () => {
    it("moves some and leaves the others on their place", () => {
        expect(moveWithin(["a", "x", "b", "y", "c"], ["c", "a", "b"])).toEqual(["c", "x", "a", "y", "b"]);
        expect(moveWithin(["a", "b"], ["gone", "b", "a"])).toEqual(["b", "a"]);
        expect(moveTo(["a", "b", "c"], "a", "c")).toEqual(["b", "c", "a"]);
        expect(moveTo(["a", "b"], "a", "gone")).toEqual(["a", "b"]);
    });

    it("follows floors and areas of Home Assistant", () => {
        expect(ids("ha")).toEqual([["Low", ["kitchen", "living"]], ["Up", ["bed"]], ["Other", ["shed"]]]);
    });

    it("has no headings without floors", () => {
        expect(ids("ha", [], {areas: {}})).toEqual([[undefined, ["kitchen", "bed", "living", "shed"]]]);
    });

    it("uses the own order, new rooms at the end", () => {
        expect(ids("custom", ["living", "bed"])).toEqual([[undefined, ["living", "bed", "kitchen", "shed"]]]);
    });
});
