// Added by maximilian1001 (2026): the lights of Home Assistant with changes made by hand on top, and the
// functions that make them. A change shows at once; what Home Assistant reports takes over shortly after.

import {useCallback, useEffect, useRef, useState} from "react";
import {LightSender} from "../lightSender";
import {LightChange, LiveLight, fitChange, readLight, turnOnData} from "../roomLights";

/** ms a change stays on screen after the last command: bridges report old values in between */
const HOLD = 2500;

export type LiveLights = {
    get: (ids: Array<string>) => Array<LiveLight>,
    /** sliders and color wheel: many changes in a row, sent as fast as the lights can take them */
    change: (id: string, change: LightChange) => void,
    toggle: (ids: Array<string>, on: boolean) => void,
    /** a gesture ended: running dynamic scenes take over the brightness, or let go of recolored lights */
    release: (ids: Array<string>, what: "brightness" | "color") => void,
    /** ids of lights with a change Home Assistant has not reported yet */
    settle: () => Promise<void>
};

export function useLiveLights(hass: any, onReleased?: () => void): LiveLights {
    const hassRef = useRef(hass);
    hassRef.current = hass;
    const releasedRef = useRef(onReleased);
    releasedRef.current = onReleased;
    const changes = useRef<{[id: string]: {change: LightChange, until: number}}>({});
    const [, redraw] = useState(0);
    const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const sender = useRef<LightSender | null>(null);
    if (!sender.current) {
        sender.current = new LightSender(
            (id, data) => hassRef.current.callService("light", "turn_on", {entity_id: id, transition: 0.3, ...data}),
            (id) => hassRef.current?.entities?.[id]?.platform ?? ""
        );
    }

    const sweep = useCallback(() => {
        timer.current = null;
        const now = Date.now();
        const left = Object.entries(changes.current).filter(([, c]) => c.until > now);
        changes.current = Object.fromEntries(left);
        redraw(n => n + 1);
        if (left.length > 0) {
            timer.current = setTimeout(sweep, Math.max(50, Math.min(...left.map(([, c]) => c.until)) - now));
        }
    }, []);
    useEffect(() => () => {
        if (timer.current) {
            clearTimeout(timer.current);
        }
    }, []);

    const note = (id: string, change: LightChange) => {
        const old = {...changes.current[id]?.change};
        if (change.hs) {
            delete old.kelvin;
        }
        if (change.kelvin) {
            delete old.hs;
        }
        changes.current[id] = {change: {...old, ...change}, until: Date.now() + HOLD};
        redraw(n => n + 1);
        if (!timer.current) {
            timer.current = setTimeout(sweep, HOLD);
        }
    };

    const read = (id: string) => readLight(hassRef.current?.states?.[id], id, changes.current[id]?.change);

    return {
        get: (ids) => ids.map(read),
        change: (id, wanted) => {
            const light = read(id);
            const change = light.available ? fitChange(light, wanted) : null;
            if (!change) {
                return;
            }
            const data = turnOnData(light, change);
            note(id, {...change, on: true, ...(data.brightness_pct ? {pct: data.brightness_pct} : {})});
            sender.current!.push(id, data);
        },
        toggle: (ids, on) => {
            const usable = ids.filter(id => read(id).available);
            if (usable.length === 0) {
                return;
            }
            usable.forEach(id => {
                sender.current!.drop(id);
                delete changes.current[id];
                note(id, {on});
            });
            hassRef.current.callService("light", on ? "turn_on" : "turn_off", {entity_id: usable}).catch(() => {
                usable.forEach(id => delete changes.current[id]);
                redraw(n => n + 1);
            });
        },
        release: (ids, what) => {
            if (ids.length === 0) {
                return;
            }
            const message = what === "color" ? {color: ids} :
                {brightness: Object.fromEntries(ids.map(read).filter(l => l.on).map(l => [l.id, l.pct]))};
            hassRef.current.callWS({type: "scene_studio/light_changed", ...message})
                .then(() => releasedRef.current?.())
                .catch(() => {/* only matters while a dynamic scene runs */});
        },
        settle: async () => {
            const waiting = Object.values(changes.current).map(c => c.until);
            if (waiting.length > 0) {
                await new Promise(resolve => setTimeout(resolve, Math.max(0, Math.max(...waiting) - Date.now()) + 50));
            }
        }
    };
}
