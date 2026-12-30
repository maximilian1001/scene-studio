// Added by maximilian1001 (2026): sorts elements by dragging (mouse, pen, finger) or with the arrow keys.
// Every element carries its id in ``data-order-id``; only those of the same list take part.

import React, {useEffect, useRef, useState} from "react";
import {moveTo} from "../roomOrder";

export function useDragOrder(onMove: (list: Array<string>) => void, onDrop: (list: Array<string>) => void) {
    const [dragged, setDragged] = useState<string | null>(null);
    const callbacks = useRef({onMove, onDrop});
    callbacks.current = {onMove, onDrop};
    const stop = useRef<(() => void) | null>(null);
    useEffect(() => () => stop.current?.(), []);

    const start = (e: React.PointerEvent<HTMLElement>, id: string, ids: Array<string>) => {
        if (e.button !== 0 || stop.current) {
            return;
        }
        e.preventDefault();
        const root = e.currentTarget.getRootNode() as Document | ShadowRoot;
        const pointer = e.pointerId;
        let list = ids;
        const move = (event: PointerEvent) => {
            if (event.pointerId !== pointer) {
                return;
            }
            const under = root.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>("[data-order-id]")?.dataset.orderId;
            const next = under ? moveTo(list, id, under) : list;
            if (next !== list) {
                list = next;
                callbacks.current.onMove(list);
            }
        };
        const end = (event: PointerEvent) => {
            if (event.pointerId === pointer) {
                stop.current?.();
                if (list !== ids) {
                    callbacks.current.onDrop(list);
                }
            }
        };
        // on the window: an element that changes its place in the page loses the pointer
        window.addEventListener("pointermove", move);
        window.addEventListener("pointerup", end);
        window.addEventListener("pointercancel", end);
        stop.current = () => {
            window.removeEventListener("pointermove", move);
            window.removeEventListener("pointerup", end);
            window.removeEventListener("pointercancel", end);
            stop.current = null;
            setDragged(null);
        };
        setDragged(id);
    };
    const key = (e: React.KeyboardEvent<HTMLElement>, id: string, ids: Array<string>) => {
        const by = ["ArrowUp", "ArrowLeft"].includes(e.key) ? -1 : ["ArrowDown", "ArrowRight"].includes(e.key) ? 1 : 0;
        const target = by && ids[ids.indexOf(id) + by];
        if (by) {
            e.preventDefault();
        }
        if (target) {
            const next = moveTo(ids, id, target);
            callbacks.current.onMove(next);
            callbacks.current.onDrop(next);
            // an element that changes its place in the page loses the focus
            const element = e.currentTarget;
            requestAnimationFrame(() => element.focus());
        }
    };
    return {
        dragged,
        /** for the element that is taken to drag */
        handle: (id: string, ids: Array<string>) => ({
            onPointerDown: (e: React.PointerEvent<HTMLElement>) => start(e, id, ids),
            onKeyDown: (e: React.KeyboardEvent<HTMLElement>) => key(e, id, ids)
        })
    };
}
