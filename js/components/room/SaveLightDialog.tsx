// Added by maximilian1001 (2026): saves the light in the room, into the active scene or as a new one.

import React, {useState} from "react";
import {Translate} from "../../i18n";
import {SavedScene} from "../../tunables";

export const SaveLightDialog: React.FunctionComponent<{
    t: Translate,
    /** the active scene of the room, if it can take the light over */
    scene?: SavedScene,
    sceneName?: string,
    suggestion: string,
    onSaveNew: (name: string) => Promise<void>,
    onUpdate: (scene: SavedScene) => Promise<void>,
    onClose: () => void
}> = ({t, scene, sceneName, suggestion, onSaveNew, onUpdate, onClose}) => {
    const [name, setName] = useState(suggestion);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");

    const run = async (job: () => Promise<void>) => {
        setBusy(true);
        setError("");
        try {
            await job();
            onClose();
        } catch (err: any) {
            setError(err?.message ?? String(err));
            setBusy(false);
        }
    };

    return (
        <div className={"sp-overlay sp-dialog-overlay"} onClick={(e) => e.target === e.currentTarget && !busy && onClose()}>
            <form
                className={"sp-dialog sp-save-light"}
                role={"dialog"}
                aria-modal={"true"}
                aria-label={t("rv_save_light")}
                onSubmit={(e) => {
                    e.preventDefault();
                    if (name.trim() && !busy) {
                        run(() => onSaveNew(name.trim()));
                    }
                }}
            >
                <h3>{t("rv_save_light")}</h3>
                <div className={"sp-secondary sp-small"}>{t("rv_save_help")}</div>
                {
                    scene &&
                    <>
                        <button type={"button"} className={"sp-btn primary sp-save-into"} disabled={busy} onClick={() => run(() => onUpdate(scene))}>
                            {t("rv_save_into", {name: sceneName ?? scene.name})}
                        </button>
                        <div className={"sp-or"}><span>{t("rv_or")}</span></div>
                    </>
                }
                <label className={"sp-field"}>
                    <span className={"sp-field-label"}>{t("rv_new_name")}</span>
                    <input className={"sp-input sp-save-name"} type={"text"} value={name} placeholder={t("name_placeholder")} onChange={(e) => setName(e.target.value)}/>
                </label>
                {error && <div className={"sp-error"}>{error}</div>}
                <div className={"sp-actions sp-actions-end"}>
                    <button type={"button"} className={"sp-btn text"} disabled={busy} onClick={onClose}>{t("cancel")}</button>
                    <button type={"submit"} className={"sp-btn sp-save-new" + (scene ? "" : " primary")} disabled={busy || !name.trim()}>{busy ? t("rv_saving") : t("rv_save_new")}</button>
                </div>
            </form>
        </div>
    );
};
