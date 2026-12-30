// Added by maximilian1001 (2026): sorts the rooms, either in Home Assistant itself or only here.

import React from "react";
import {Translate} from "../../i18n";
import HaIcon from "../hass/building_blocks/HaIcon";
import {useDragOrder} from "../../hooks/useDragOrder";
import {OrderMode, RoomGroup} from "../../roomOrder";

type Entry = {id: string, name: string, icon: string};

export const ArrangeRooms: React.FunctionComponent<{
    t: Translate,
    mode: OrderMode,
    groups: Array<RoomGroup<Entry>>,
    onMode: (mode: OrderMode) => void,
    /** new order of the rooms of one group; ``done``: let go, store it */
    onOrder: (ids: Array<string>, done: boolean) => void,
    onClose: () => void
}> = ({t, mode, groups, onMode, onOrder, onClose}) => {
    const drag = useDragOrder(ids => onOrder(ids, false), ids => onOrder(ids, true));
    return (
        <div className={"sp-arrange-rooms"}>
            <div className={"sp-section-head"}>
                <h3>{t("ro_title")}</h3>
                <button className={"sp-btn primary sp-arrange-done"} onClick={onClose}>{t("done")}</button>
            </div>
            <div className={"sp-order-modes"} role={"radiogroup"} aria-label={t("ro_title")}>
                {(["ha", "custom"] as Array<OrderMode>).map(m => (
                    <button key={m} role={"radio"} aria-checked={m === mode} data-order-mode={m} className={m === mode ? "active" : ""} onClick={() => m !== mode && onMode(m)}>
                        {t(m === "ha" ? "ro_ha" : "ro_custom")}
                    </button>
                ))}
            </div>
            <div className={"sp-secondary sp-small"}>
                {t(mode === "ha" ? "ro_ha_help" : "ro_custom_help")}{groups.length > 1 && " " + t("ro_floors")}
            </div>
            {groups.map(g => {
                const ids = g.rooms.map(r => r.id);
                return (
                    <React.Fragment key={g.key}>
                        {g.name && <h4 className={"sp-floor"}>{g.name}</h4>}
                        <div className={"sp-order-list"}>
                            {g.rooms.map(r => (
                                <div key={r.id} data-order-id={r.id} className={"sp-order-row" + (drag.dragged === r.id ? " dragging" : "")}>
                                    <HaIcon icon={r.icon} size={24}/>
                                    <span className={"sp-grow"}>{r.name}</span>
                                    <button className={"sp-order-handle"} aria-label={t("ro_move", {name: r.name})} {...drag.handle(r.id, ids)}>
                                        <HaIcon icon={"mdi:drag-horizontal-variant"} size={24}/>
                                    </button>
                                </div>
                            ))}
                        </div>
                    </React.Fragment>
                );
            })}
        </div>
    );
};
