// Added by maximilian1001 (2026): slider that does not move when a finger only scrolls the page.
//
// The browser's own slider jumps to the finger at the first touch, before it is clear what the finger wants. So the
// frame around it takes the pointer: a finger moves the slider once it goes sideways (or taps), a mouse at once. The
// slider itself keeps the keyboard and screen readers. Use this one for every slider of the panel.

import React, {useEffect, useRef} from "react";
import {touchIntent, valueAt} from "../sliderTouch";

export const RangeInput: React.FunctionComponent<Omit<React.InputHTMLAttributes<HTMLInputElement>, "type" | "onChange" | "min" | "max" | "step" | "value"> & {
    min: number,
    max: number,
    step?: number,
    value: number,
    /** class of the frame, for its place in the layout */
    frameClass?: string,
    /** width of the thumb in px (default: the one of the browser) */
    thumb?: number,
    /** a finger or the mouse takes the slider */
    onTake?: () => void,
    onValue: (value: number) => void,
    /** and lets it go */
    onRelease?: () => void
}> = ({min, max, step = 1, value, frameClass, thumb = 16, onTake, onValue, onRelease, disabled, style, ...rest}) => {
    const frame = useRef<HTMLSpanElement | null>(null);
    const input = useRef<HTMLInputElement | null>(null);
    const touch = useRef<{x: number, y: number, moved: boolean} | null>(null);
    const sliding = useRef(false);
    const last = useRef<number | null>(null);

    // the page must not scroll while a finger moves the slider: only a listener that is not passive can prevent that
    useEffect(() => {
        const el = frame.current;
        const hold = (e: TouchEvent) => {
            if (sliding.current && e.cancelable) {
                e.preventDefault();
            }
        };
        el?.addEventListener("touchmove", hold, {passive: false});
        return () => el?.removeEventListener("touchmove", hold);
    }, []);

    const slideTo = (x: number) => {
        const el = input.current;
        if (!el) {
            return;
        }
        if (!sliding.current) {
            sliding.current = true;
            last.current = value;
            onTake?.();
        }
        const {left, width} = el.getBoundingClientRect();
        const next = valueAt(x, {left, width, thumb, min, max, step, rtl: getComputedStyle(el).direction === "rtl"});
        if (next !== last.current) {
            last.current = next;
            onValue(next);
        }
    };
    const release = () => {
        touch.current = null;
        if (sliding.current) {
            sliding.current = false;
            onRelease?.();
        }
    };

    return (
        <span
            ref={frame}
            className={"sp-range-frame " + (frameClass ?? "") + (disabled ? " disabled" : "")}
            onPointerDown={(e) => {
                e.stopPropagation();
                if (disabled || e.button !== 0 || !e.isPrimary) {
                    return;
                }
                if (e.pointerType === "touch") {
                    touch.current = {x: e.clientX, y: e.clientY, moved: false};
                    return;
                }
                touch.current = null;
                // keeps the focus on the slider, the frame cannot have it
                e.preventDefault();
                input.current?.focus({preventScroll: true});
                e.currentTarget.setPointerCapture?.(e.pointerId);
                slideTo(e.clientX);
            }}
            onPointerMove={(e) => {
                if (!e.isPrimary) {
                    return;
                }
                // a touch without a click leaves its start behind, a mouse passing by must not go on with it
                const g = e.pointerType === "touch" ? touch.current : null;
                if (g && !g.moved) {
                    const intent = touchIntent(e.clientX - g.x, e.clientY - g.y);
                    if (!intent) {
                        return;
                    }
                    g.moved = true;
                    if (intent === "slide") {
                        slideTo(e.clientX);
                    }
                } else if (sliding.current && (g || e.buttons)) {
                    slideTo(e.clientX);
                }
            }}
            onPointerUp={(e) => {
                // a finger that did not move waits for its click
                if (e.isPrimary && !(touch.current && !touch.current.moved)) {
                    release();
                }
            }}
            onPointerCancel={(e) => {
                if (e.isPrimary) {
                    release();
                }
            }}
            onClick={(e) => {
                e.stopPropagation();
                // a tap: the browser sends no click for a touch that only stops the scrolling page
                if (touch.current && !touch.current.moved && !disabled) {
                    slideTo(e.clientX);
                    release();
                }
            }}
        >
            <input
                {...rest}
                ref={input}
                type={"range"}
                min={min}
                max={max}
                step={step}
                value={value}
                disabled={disabled}
                style={{...style, pointerEvents: "none"}}
                onChange={(e) => onValue(Number(e.target.value))}
            />
        </span>
    );
};
