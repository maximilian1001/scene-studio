// Added by maximilian1001 (2026): color wheel for the lights of a room. Lights with the same color share a
// pin and move together; tapping one light of a shared pin below the wheel takes it out.

import React, {useEffect, useMemo, useRef, useState} from "react";
import HaIcon from "../hass/building_blocks/HaIcon";
import {Translate} from "../../i18n";
import {LiveLights} from "../../hooks/useLiveLights";
import {KELVIN_MAX, KELVIN_MIN, LiveLight, Pin, Point, WheelTab, averagePct, changeAt, dimTogether, kelvinRgb, lightRgb, pinMates, pinsOf} from "../../roomLights";
import {rgbToHex} from "../../palette";
import {Dimmer, LampTile} from "./Parts";

/** a finger lets go this close to another pin: the lights join it */
const SNAP_DISTANCE = 0.15;
/** a finger this close takes a pin, elsewhere the disc moves the selected lights there */
const GRAB_DISTANCE = 0.16;

const WHITE_DISC = "linear-gradient(180deg, " +
    [0, 0.2, 0.4, 0.6, 0.8, 1].map(p => rgbToHex(kelvinRgb(1e6 / (1e6 / KELVIN_MIN - p * (1e6 / KELVIN_MIN - 1e6 / KELVIN_MAX))))).join(", ") + ")";

export const LightSheet: React.FunctionComponent<{
    t: Translate,
    room: string,
    ids: Array<string>,
    initial: string,
    live: LiveLights,
    onTouched: () => void,
    onSave?: () => void,
    onClose: () => void
}> = ({t, room, ids, initial, live, onTouched, onSave, onClose}) => {
    const lights = live.get(ids);
    const colored = (l: LiveLight) => l.available && (l.color || l.white);
    const [selected, setSelected] = useState<Array<string>>(() => pinMates(lights, initial));
    const chosen = lights.filter(l => selected.includes(l.id));
    const canColor = chosen.some(l => l.color);
    const canWhite = chosen.some(l => l.color || l.white);
    const [tab, setTab] = useState<WheelTab>(() => lights.find(l => l.id === initial)?.mode ?? "color");
    const disc = useRef<HTMLDivElement | null>(null);
    const drag = useRef<{ids: Array<string>, moved: boolean} | null>(null);
    const dimStart = useRef<Array<LiveLight>>([]);
    const [dragging, setDragging] = useState(false);

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [onClose]);

    // the light that was tapped is in view below the wheel
    const strip = useRef<HTMLDivElement | null>(null);
    useEffect(() => {
        const row = strip.current;
        const tile = row?.querySelector<HTMLElement>(`[data-light-id="${initial}"]`)?.parentElement;
        if (row && tile) {
            row.scrollLeft = tile.offsetLeft - (row.clientWidth - tile.offsetWidth) / 2;
        }
    }, [initial]);

    // selected lights keep a pin of their own while others with the same color are not selected
    const pins: Array<Pin> = useMemo(() => {
        const mine = pinsOf(lights.filter(l => selected.includes(l.id)), tab);
        const others = pinsOf(lights.filter(l => !selected.includes(l.id)), tab);
        return [...others, ...mine];
    }, [lights, selected, tab]);

    const select = (light: LiveLight) => {
        const mates = pinMates(lights, light.id);
        // a second tap on a light of the selected pin takes only this one
        const next = selected.length > 1 && selected.includes(light.id) ? [light.id] : mates;
        setSelected(next);
        if (colored(light)) {
            setTab(light.color || light.white ? light.mode : "color");
        }
    };

    const pointAt = (e: React.PointerEvent): Point => {
        const box = disc.current!.getBoundingClientRect();
        return {x: (e.clientX - box.left) / box.width * 2 - 1, y: (e.clientY - box.top) / box.height * 2 - 1};
    };
    const put = (targets: Array<string>, point: Point) => {
        const change = changeAt(tab, point);
        targets.forEach(id => live.change(id, change));
        onTouched();
    };

    const onDown = (e: React.PointerEvent<HTMLDivElement>) => {
        if (e.button !== 0) {
            return;
        }
        const point = pointAt(e);
        const near = pins.map(pin => ({pin, d: Math.hypot(pin.point.x - point.x, pin.point.y - point.y)}))
            .filter(p => p.d < GRAB_DISTANCE)
            // of two pins at the same place the selected one is on top
            .sort((a, b) => a.d - b.d || Number(b.pin.lights.some(l => selected.includes(l.id))) - Number(a.pin.lights.some(l => selected.includes(l.id))))[0];
        if (!near && Math.hypot(point.x, point.y) > 1.08) {
            return;
        }
        e.currentTarget.setPointerCapture?.(e.pointerId);
        const taken = near ? near.pin.lights.map(l => l.id) : selected;
        setSelected(taken);
        drag.current = {ids: taken, moved: false};
        setDragging(true);
        if (!near) {
            live.release(taken, "color");
            drag.current.moved = true;
            put(taken, point);
        }
    };
    const start = useRef<Point | null>(null);
    const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
        const d = drag.current;
        if (!d) {
            return;
        }
        const point = pointAt(e);
        if (!d.moved) {
            start.current ??= point;
            if (Math.hypot(point.x - start.current.x, point.y - start.current.y) < 0.03) {
                return;
            }
            d.moved = true;
            // a running dynamic scene would paint over the new color
            live.release(d.ids, "color");
        }
        put(d.ids, point);
    };
    const onUp = (e: React.PointerEvent<HTMLDivElement>) => {
        const d = drag.current;
        drag.current = null;
        start.current = null;
        setDragging(false);
        if (!d?.moved) {
            return;
        }
        const point = pointAt(e);
        const other = pins.filter(p => !p.lights.some(l => d.ids.includes(l.id)))
            .map(pin => ({pin, d: Math.hypot(pin.point.x - point.x, pin.point.y - point.y)}))
            .filter(p => p.d < SNAP_DISTANCE).sort((a, b) => a.d - b.d)[0];
        if (other) {
            put(d.ids, other.pin.point);
            setSelected([...d.ids, ...other.pin.lights.map(l => l.id)]);
        }
    };

    const pct = averagePct(chosen);
    const dimmable = chosen.some(l => l.dimmable);
    const hint = chosen.length > 1 ? t("rv_pin_shared", {n: chosen.length}) :
        !canWhite && !canColor ? t("rv_no_color") : t("rv_pin_hint");

    return (
        <div className={"sp-overlay sp-light-overlay"} onClick={(e) => e.target === e.currentTarget && onClose()}>
            <div className={"sp-sheet sp-light-sheet"} role={"dialog"} aria-modal={"true"} aria-label={t("rv_colors_of", {room})}>
                <div className={"sp-sheet-head"}>
                    <button className={"sp-icon-btn"} aria-label={t("close")} onClick={onClose}><HaIcon icon={"mdi:close"} size={24}/></button>
                    <div className={"sp-sheet-title"}>{room}</div>
                    {onSave && <button className={"sp-btn text sp-light-save"} onClick={onSave}>{t("save")}</button>}
                    <button className={"sp-btn primary sp-light-done"} onClick={onClose}>{t("done")}</button>
                </div>
                <div className={"sp-light-body"}>
                    <div
                        ref={disc}
                        className={"sp-wheel " + tab + (canColor || canWhite ? "" : " disabled")}
                        style={tab === "white" ? {background: WHITE_DISC} : undefined}
                        onPointerDown={onDown}
                        onPointerMove={onMove}
                        onPointerUp={onUp}
                        onPointerCancel={onUp}
                    >
                        {pins.map(pin => {
                            const active = pin.lights.some(l => selected.includes(l.id));
                            const color = rgbToHex(lightRgb(pin.lights[0]));
                            return (
                                <span
                                    key={"pin_" + (active ? "sel" : pin.key)}
                                    className={"sp-pin" + (active ? " active" : "") + (active && dragging ? " dragging" : "")}
                                    data-pin={pin.lights.map(l => l.id).join(" ")}
                                    style={{left: (pin.point.x + 1) * 50 + "%", top: (pin.point.y + 1) * 50 + "%", "--sp-pin": color} as React.CSSProperties}
                                >
                                    {
                                        active &&
                                        <span className={"sp-pin-head"}>
                                            {pin.lights.length > 1 ? <b>{pin.lights.length}</b> : <HaIcon icon={pin.lights[0].icon ?? "mdi:lightbulb"} size={24}/>}
                                        </span>
                                    }
                                </span>
                            );
                        })}
                    </div>

                    <div className={"sp-wheel-tabs"} role={"tablist"}>
                        <button role={"tab"} aria-selected={tab === "color"} aria-label={t("color_tab")} title={t("color_tab")} disabled={!canColor} className={"sp-wheel-tab color" + (tab === "color" ? " active" : "")} onClick={() => setTab("color")}/>
                        <button role={"tab"} aria-selected={tab === "white"} aria-label={t("white_tab")} title={t("white_tab")} disabled={!canWhite} className={"sp-wheel-tab white" + (tab === "white" ? " active" : "")} onClick={() => setTab("white")}/>
                    </div>
                    <div className={"sp-secondary sp-small sp-light-hint"}>{hint}</div>

                    <div className={"sp-light-dim"}>
                        <HaIcon icon={"mdi:brightness-6"} size={20}/>
                        <Dimmer
                            value={pct}
                            label={t("brightness")}
                            disabled={!dimmable}
                            onStart={() => {
                                dimStart.current = live.get(selected);
                            }}
                            onChange={(value) => {
                                Object.entries(dimTogether(dimStart.current, value)).forEach(([id, p]) => live.change(id, {pct: p}));
                                onTouched();
                            }}
                            onEnd={() => live.release(selected, "brightness")}
                        />
                        <span className={"sp-light-pct"}>{pct} %</span>
                    </div>

                    <div ref={strip} className={"sp-lamps strip"}>
                        {lights.map(light => (
                            <LampTile
                                key={light.id}
                                t={t}
                                light={light}
                                selected={selected.includes(light.id)}
                                faded={!selected.includes(light.id)}
                                onTap={() => select(light)}
                                onToggle={(on) => {
                                    live.toggle([light.id], on);
                                    onTouched();
                                }}
                                onDim={(value) => {
                                    live.change(light.id, {pct: value});
                                    onTouched();
                                }}
                                onDimEnd={() => live.release([light.id], "brightness")}
                            />
                        ))}
                    </div>
                </div>
            </div>
        </div>
    );
};

