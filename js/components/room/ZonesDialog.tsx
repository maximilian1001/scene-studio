// Added by maximilian1001 (2026): chooses which light groups are zones of a room.

import React, {useState} from "react";
import {Translate} from "../../i18n";
import {Zone} from "../../zones";

export const ZonesDialog: React.FunctionComponent<{
    t: Translate,
    room: string,
    groups: Array<Zone>,
    chosen: Array<string>,
    lightName: (id: string) => string,
    onSave: (ids: Array<string>) => Promise<void>,
    onClose: () => void
}> = ({t, room, groups, chosen, lightName, onSave, onClose}) => {
    const [ids, setIds] = useState(chosen);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const save = async () => {
        setBusy(true);
        try {
            await onSave(ids);
            onClose();
        } catch (err: any) {
            setError(err?.message ?? String(err));
            setBusy(false);
        }
    };
    return (
        <div className={"sp-overlay sp-dialog-overlay"} onClick={(e) => e.target === e.currentTarget && !busy && onClose()}>
            <div className={"sp-dialog sp-zones-dialog"} role={"dialog"} aria-modal={"true"} aria-label={t("rv_zones_of", {room})}>
                <h3>{t("rv_zones_of", {room})}</h3>
                <div className={"sp-secondary sp-small"}>{t(groups.length > 0 ? "rv_zones_help" : "rv_zones_none")}</div>
                {groups.map(g => (
                    <label key={g.id} className={"sp-zone-row"} data-zone-id={g.id}>
                        <input
                            type={"checkbox"}
                            checked={ids.includes(g.id)}
                            onChange={(e) => setIds(e.target.checked ? [...ids, g.id] : ids.filter(id => id !== g.id))}
                        />
                        <span>
                            <span className={"sp-zone-name"}>{g.name}</span>
                            <span className={"sp-secondary sp-small"}>{g.lights.map(lightName).join(", ")}</span>
                        </span>
                    </label>
                ))}
                {groups.length > 0 && <div className={"sp-secondary sp-small"}>{t("rv_zones_more")}</div>}
                {error && <div className={"sp-error"}>{error}</div>}
                <div className={"sp-actions sp-actions-end"}>
                    <button className={"sp-btn text"} disabled={busy} onClick={onClose}>{t("cancel")}</button>
                    <button className={"sp-btn primary sp-zones-save"} disabled={busy} onClick={save}>{t("save")}</button>
                </div>
            </div>
        </div>
    );
};
