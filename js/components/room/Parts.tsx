// Added by maximilian1001 (2026): parts of the room view: switch, brightness slider and the tile of a light
// (tap: colors, hold: the tile becomes a dimmer).

import React, {useEffect, useRef, useState} from "react";
import HaIcon from "../hass/building_blocks/HaIcon";
import {Translate} from "../../i18n";
import {LiveLight, lightRgb, lightSurface} from "../../roomLights";

export const Toggle: React.FunctionComponent<{
    on: boolean,
    label: string,
    disabled?: boolean,
    onChange: (on: boolean) => void
}> = ({on, label, disabled, onChange}) => (
    <button
        type={"button"}
        role={"switch"}
        aria-checked={on}
        aria-label={label}
        disabled={disabled}
        className={"sp-toggle" + (on ? " on" : "")}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => {
            e.stopPropagation();
            onChange(!on);
        }}
    ><span/></button>
);

/** Slider for one value: ``onStart`` when it is taken, ``onEnd`` when it is let go. */
export const Dimmer: React.FunctionComponent<{
    value: number,
    label: string,
    disabled?: boolean,
    onStart?: () => void,
    onChange: (value: number) => void,
    onEnd: () => void
}> = ({value, label, disabled, onStart, onChange, onEnd}) => {
    // while the finger is on the slider it shows the finger, not the average of rounded values
    const [held, setHeld] = useState<number | null>(null);
    const taken = useRef(false);
    const take = () => {
        if (!taken.current) {
            taken.current = true;
            onStart?.();
        }
    };
    const end = () => {
        if (taken.current) {
            taken.current = false;
            setHeld(null);
            onEnd();
        }
    };
    const shown = held ?? value;
    return (
        <input
            type={"range"}
            className={"sp-dimmer"}
            min={0}
            max={100}
            step={1}
            disabled={disabled}
            value={shown}
            aria-label={label}
            aria-valuetext={shown + " %"}
            style={{"--sp-value": shown + "%"} as React.CSSProperties}
            onClick={(e) => e.stopPropagation()}
            onPointerDown={(e) => {
                e.stopPropagation();
                take();
            }}
            onPointerUp={end}
            onPointerCancel={end}
            onBlur={end}
            onKeyUp={end}
            onChange={(e) => {
                take();
                const next = Math.max(1, Number(e.target.value));
                setHeld(next);
                onChange(next);
            }}
        />
    );
};

const HOLD_MS = 280;
const MOVE_TOLERANCE = 9;

export const LampTile: React.FunctionComponent<{
    t: Translate,
    light: LiveLight,
    selected?: boolean,
    /** other lights are selected (color wheel) */
    faded?: boolean,
    onTap: () => void,
    onToggle: (on: boolean) => void,
    onDim: (pct: number) => void,
    onDimEnd: () => void
}> = ({t, light, selected, faded, onTap, onToggle, onDim, onDimEnd}) => {
    const element = useRef<HTMLDivElement | null>(null);
    const [dim, setDim] = useState<number | null>(null);
    // the newest functions for the listeners below, which are registered once
    const latest = useRef({light, onDim, onDimEnd});
    latest.current = {light, onDim, onDimEnd};
    const gesture = useRef<{x: number, y: number, last: number, timer: ReturnType<typeof setTimeout> | null, start: number, pct: number, moved: boolean} | null>(null);
    const dimming = useRef(false);
    const suppressTap = useRef(false);

    const startDim = () => {
        const g = gesture.current;
        const {light: now} = latest.current;
        if (!g || !now.dimmable || !now.available) {
            return;
        }
        g.timer = null;
        g.start = now.on ? now.pct : 0;
        g.y = g.last;
        g.pct = g.start;
        dimming.current = true;
        suppressTap.current = true;
        setDim(g.start);
        navigator.vibrate?.(12);
    };

    const stop = () => {
        const g = gesture.current;
        if (g?.timer) {
            clearTimeout(g.timer);
        }
        gesture.current = null;
        if (dimming.current) {
            dimming.current = false;
            setDim(null);
            if (g?.moved) {
                latest.current.onDimEnd();
            }
        }
    };

    // a finger that dims must not scroll the page: only a listener that is not passive can prevent that
    useEffect(() => {
        const el = element.current;
        const hold = (e: TouchEvent) => {
            if (dimming.current && e.cancelable) {
                e.preventDefault();
            }
        };
        el?.addEventListener("touchmove", hold, {passive: false});
        return () => {
            el?.removeEventListener("touchmove", hold);
            if (gesture.current?.timer) {
                clearTimeout(gesture.current.timer);
            }
        };
    }, []);

    const surface = light.on && light.available ? lightSurface([lightRgb(light)], light.pct || 100) : undefined;
    const label = !light.available ? t("rv_unavailable") : light.on ? (light.dimmable ? light.pct + " %" : t("rv_on")) : t("rv_off");

    return (
        <div className={"sp-lamp-cell"}>
            {dim !== null && <span className={"sp-lamp-bubble"}>{dim} %</span>}
            <div
                ref={element}
                role={"button"}
                tabIndex={0}
                aria-label={`${light.name}, ${label}`}
                data-light-id={light.id}
                className={"sp-lamp" + (light.on ? " on" : "") + (light.available ? "" : " gone") + (selected ? " selected" : "") + (faded ? " faded" : "") + (dim !== null ? " dimming" : "")}
                style={surface}
                onContextMenu={(e) => e.preventDefault()}
                onPointerDown={(e) => {
                    if (e.button !== 0) {
                        return;
                    }
                    suppressTap.current = false;
                    e.currentTarget.setPointerCapture?.(e.pointerId);
                    gesture.current = {x: e.clientX, y: e.clientY, last: e.clientY, timer: setTimeout(startDim, HOLD_MS), start: 0, pct: 0, moved: false};
                }}
                onPointerMove={(e) => {
                    const g = gesture.current;
                    if (!g) {
                        return;
                    }
                    g.last = e.clientY;
                    if (!dimming.current) {
                        if (Math.hypot(e.clientX - g.x, e.clientY - g.y) > MOVE_TOLERANCE && g.timer) {
                            // scrolling, not holding
                            clearTimeout(g.timer);
                            g.timer = null;
                            suppressTap.current = true;
                        }
                        return;
                    }
                    const height = e.currentTarget.clientHeight || 150;
                    const pct = Math.min(100, Math.max(1, Math.round(g.start + (g.y - e.clientY) * 100 / height)));
                    if (pct !== g.pct && (g.moved || Math.abs(e.clientY - g.y) > 2)) {
                        g.pct = pct;
                        g.moved = true;
                        setDim(pct);
                        latest.current.onDim(pct);
                    }
                }}
                onPointerUp={stop}
                onPointerCancel={stop}
                onClick={() => {
                    if (suppressTap.current) {
                        suppressTap.current = false;
                        return;
                    }
                    if (light.available) {
                        onTap();
                    }
                }}
                onKeyDown={(e) => {
                    if (e.target !== e.currentTarget || !light.available) {
                        return;
                    }
                    if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        onTap();
                    } else if (light.dimmable && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
                        e.preventDefault();
                        onDim(Math.min(100, Math.max(1, light.pct + (e.key === "ArrowUp" ? 5 : -5))));
                    }
                }}
                onKeyUp={(e) => {
                    if (e.target === e.currentTarget && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
                        onDimEnd();
                    }
                }}
            >
                {/* the content stays while the fader covers it: a touch ends when the element it began on is removed */}
                <span className={"sp-lamp-main"}>
                    <HaIcon icon={light.icon ?? "mdi:lightbulb"} size={28}/>
                    <span className={"sp-lamp-title"}>{light.name}</span>
                    <span className={"sp-lamp-state"}>{label}</span>
                </span>
                <span className={"sp-lamp-foot"}>
                    <Toggle on={light.on} label={light.name} disabled={!light.available} onChange={onToggle}/>
                </span>
                {dim !== null && <span className={"sp-lamp-fader"}><span style={{height: dim + "%"}}/></span>}
            </div>
        </div>
    );
};
