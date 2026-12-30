// Added by maximilian1001 (2026): a finger on a brightness slider: does it dim or does it scroll the page?

/** Distance in px a finger has to go before it is clear what it does. */
const DECIDE = 8;

/** ``null`` as long as it is not clear yet. In doubt it scrolls: that changes no light. */
export const touchIntent = (dx: number, dy: number): "slide" | "scroll" | null => {
    if (Math.hypot(dx, dy) < DECIDE) {
        return null;
    }
    return Math.abs(dx) > Math.abs(dy) ? "slide" : "scroll";
};

/** Value of a slider at ``x``. The middle of the thumb stays half a thumb away from both edges. */
export const valueAt = (x: number, s: {left: number, width: number, thumb: number, min: number, max: number, step: number, rtl?: boolean}): number => {
    const part = Math.min(1, Math.max(0, (x - s.left - s.thumb / 2) / Math.max(1, s.width - s.thumb)));
    const steps = Math.round((s.rtl ? 1 - part : part) * (s.max - s.min) / s.step);
    return Math.min(s.max, s.min + steps * s.step);
};
