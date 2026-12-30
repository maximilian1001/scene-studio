// Added by maximilian1001 (2026)
import {describe, expect, it} from "vitest";
import {touchIntent, valueAt} from "./sliderTouch";

describe("finger on a slider", () => {
    it("waits until the direction is clear", () => {
        expect(touchIntent(0, 0)).toBe(null);
        expect(touchIntent(5, -5)).toBe(null);
    });

    it("dims sideways and scrolls up and down, in doubt it scrolls", () => {
        expect(touchIntent(-12, 4)).toBe("slide");
        expect(touchIntent(4, 12)).toBe("scroll");
        expect(touchIntent(10, -10)).toBe("scroll");
    });

    it("finds the value under the finger", () => {
        const s = {left: 100, width: 224, thumb: 24, min: 0, max: 100, step: 1};
        expect([0, 112, 212, 312, 999].map(x => valueAt(x, s))).toEqual([0, 0, 50, 100, 100]);
        expect(valueAt(162, {...s, rtl: true})).toBe(75);
    });

    it("keeps to the steps of the slider", () => {
        const s = {left: 0, width: 116, thumb: 16, min: -100, max: 100, step: 5};
        expect([8, 58, 60, 62, 108].map(x => valueAt(x, s))).toEqual([-100, 0, 5, 10, 100]);
        expect(valueAt(999, {...s, min: 1, max: 20, step: 1})).toBe(20);
        expect(valueAt(999, {...s, min: 0, max: 359, step: 1})).toBe(359);
    });
});
