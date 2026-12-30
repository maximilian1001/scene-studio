// Added by maximilian1001 (2026): styles of the room view, color wheel and lamp tiles.

export const ROOM_CSS = `
.sp-rooms { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 320px), 1fr)); gap: 12px; }
.sp-roomcard {
    display: flex; flex-direction: column; justify-content: space-between; gap: 6px; min-height: 104px; padding: 12px 16px 10px;
    border-radius: var(--sp-radius); background: var(--sp-card); color: var(--sp-text); border: 1px solid var(--sp-line);
    cursor: pointer; outline: none; transition: filter 0.2s;
}
.sp-roomcard.on { border-color: transparent; box-shadow: 0 2px 8px rgba(0, 0, 0, 0.25); }
.sp-roomcard:focus-visible, .sp-lamp:focus-visible { box-shadow: 0 0 0 3px var(--sp-accent); }
.sp-roomcard-head { display: flex; align-items: center; gap: 14px; min-height: 44px; }
.sp-roomcard-text { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; }
.sp-roomcard-name { font-size: 17px; font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sp-roomcard-sub { font-size: 13px; opacity: 0.8; }
/* zones of a room: smaller and indented under its card */
.sp-overview, .sp-arrange-rooms { display: flex; flex-direction: column; gap: 16px; }
.sp-room-with-zones { display: flex; flex-direction: column; gap: 6px; }
.sp-zonecards { display: flex; flex-direction: column; gap: 6px; margin-left: 14px; padding-left: 10px; border-left: 2px solid var(--sp-line); }
.sp-zonecard {
    display: flex; align-items: center; gap: 12px; min-height: 48px; padding: 4px 12px; border-radius: 12px; cursor: pointer; outline: none;
    background: var(--sp-card); color: var(--sp-text); border: 1px solid var(--sp-line);
}
.sp-zonecard.on { border-color: transparent; }
.sp-zonecard:focus-visible { box-shadow: 0 0 0 3px var(--sp-accent); }
.sp-zonecard-text { flex: 0 1 38%; min-width: 0; display: flex; flex-direction: column; }
.sp-zonecard-text > span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sp-zonecard-name { font-size: 14px; font-weight: 500; }
.sp-zonecard-sub { font-size: 12px; opacity: 0.8; }
.sp-zonecard-dim { flex: 1 1 0; min-width: 0; display: flex; }
.sp-zonecard .sp-dimmer::-webkit-slider-runnable-track { height: 6px; }
.sp-zonecard .sp-dimmer::-webkit-slider-thumb { width: 18px; height: 18px; margin-top: -6px; }
.sp-zonecard .sp-toggle { width: 42px; height: 26px; }
.sp-zonecard .sp-toggle > span { top: 3px; left: 3px; width: 20px; height: 20px; }
.sp-zonecard .sp-toggle.on > span { transform: translateX(16px); }

.sp-floor-head { display: flex; align-items: center; justify-content: space-between; min-height: 32px; }
.sp-floor { margin: 0; font-size: 15px; font-weight: 500; color: var(--sp-muted); }
.sp-order-modes { display: flex; border: 1px solid var(--sp-line); border-radius: 22px; overflow: hidden; }
.sp-order-modes button { flex: 1 1 0; min-height: 44px; padding: 4px 10px; border: none; background: transparent; color: var(--sp-text); font-size: 14px; cursor: pointer; }
.sp-order-modes button.active { background: var(--sp-accent); color: var(--sp-on-accent); font-weight: 500; }
.sp-order-list { display: flex; flex-direction: column; gap: 8px; margin-top: -6px; }
.sp-order-row {
    display: flex; align-items: center; gap: 14px; min-height: 56px; padding: 0 4px 0 16px; border-radius: 12px;
    background: var(--sp-card); border: 1px solid var(--sp-line); user-select: none; -webkit-user-select: none;
}
.sp-order-row.dragging { border-color: var(--sp-accent); box-shadow: 0 4px 14px rgba(0, 0, 0, 0.35); }
.sp-order-handle {
    display: inline-flex; align-items: center; justify-content: center; width: 52px; height: 52px; border: none; background: transparent;
    color: var(--sp-muted); touch-action: none; cursor: grab;
}
.sp-grid[hidden] { display: none; }
.sp-grid.arranging .sp-drag { user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
.sp-room-page { display: flex; flex-direction: column; gap: 20px; }
/* room under the bar with the changed light at the end of the page */
.sp-room-page > section:last-of-type { padding-bottom: 8px; }
.sp-room-top { height: 0; margin-bottom: -20px; scroll-margin: 140px; }
.sp-roomhead { cursor: default; position: sticky; top: 56px; z-index: 3; }
.sp-back {
    display: inline-flex; align-items: center; gap: 8px; height: 48px; padding: 0 16px 0 8px; border: none; border-radius: 24px; cursor: pointer;
    background: transparent; color: inherit; font: inherit; font-size: 20px; white-space: nowrap;
}
.sp-back:active { background: rgba(127, 127, 127, 0.25); }
@media (hover: hover) { .sp-back:hover { background: rgba(127, 127, 127, 0.15); } }
.sp-room-page .sp-section-head { gap: 12px; }
.sp-room-page .tile-new { padding: 0 6px; text-align: center; line-height: 1.2; }

.sp-toggle {
    flex: none; position: relative; width: 52px; height: 32px; padding: 0; border: none; border-radius: 16px; cursor: pointer;
    background: rgba(127, 127, 127, 0.4); transition: background 0.2s;
}
.sp-toggle::before { content: ""; position: absolute; inset: -6px; }
.sp-toggle > span {
    position: absolute; top: 4px; left: 4px; width: 24px; height: 24px; border-radius: 50%; background: #fff;
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.4); transition: transform 0.2s;
}
.sp-toggle.on { background: rgba(0, 0, 0, 0.35); }
.sp-toggle.on > span { transform: translateX(20px); }
.sp-toggle:focus-visible { outline: 2px solid var(--sp-accent); outline-offset: 2px; }
.sp-toggle:disabled { opacity: 0.4; cursor: default; }

.sp-dimmer {
    -webkit-appearance: none; appearance: none; width: 100%; height: 36px; margin: 0; background: transparent; cursor: pointer;
    touch-action: pan-y; outline: none;
}
.sp-dimmer::-webkit-slider-runnable-track {
    height: 10px; border-radius: 5px;
    background: linear-gradient(90deg, rgba(255, 255, 255, 0.75) var(--sp-value), rgba(0, 0, 0, 0.28) var(--sp-value));
    box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.12);
}
.sp-dimmer::-moz-range-track {
    height: 10px; border-radius: 5px;
    background: linear-gradient(90deg, rgba(255, 255, 255, 0.75) var(--sp-value), rgba(0, 0, 0, 0.28) var(--sp-value));
}
.sp-dimmer::-webkit-slider-thumb {
    -webkit-appearance: none; appearance: none; width: 24px; height: 24px; margin-top: -7px; border-radius: 50%; border: none;
    background: #fff; box-shadow: 0 1px 4px rgba(0, 0, 0, 0.5);
}
.sp-dimmer::-moz-range-thumb { width: 24px; height: 24px; border: none; border-radius: 50%; background: #fff; box-shadow: 0 1px 4px rgba(0, 0, 0, 0.5); }
.sp-dimmer:focus-visible::-webkit-slider-thumb { box-shadow: 0 0 0 3px var(--sp-accent); }
.sp-dimmer:disabled { opacity: 0.35; cursor: default; }

.sp-lamps { display: grid; grid-template-columns: repeat(auto-fill, minmax(104px, 1fr)); gap: 10px; padding-top: 4px; }
.sp-lamp-cell { position: relative; min-width: 0; }
.sp-lamp {
    position: relative; display: flex; flex-direction: column; height: 156px; border-radius: var(--sp-radius); overflow: hidden; cursor: pointer; outline: none;
    background: var(--sp-card); color: var(--sp-text); border: 1px solid var(--sp-line); touch-action: pan-x pan-y;
    user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; transition: transform 0.15s, opacity 0.2s;
}
.sp-lamp.on { border-color: transparent; }
.sp-lamp.gone { opacity: 0.45; cursor: default; }
.sp-lamp.faded { opacity: 0.6; }
.sp-lamp.selected { box-shadow: 0 0 0 2px var(--sp-bg), 0 0 0 5px var(--sp-accent); }
.sp-lamp.dimming { transform: scale(1.04); opacity: 1; cursor: ns-resize; }
.sp-lamp-main { flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; padding: 10px 8px 4px; text-align: center; }
.sp-lamp-title {
    font-size: 13px; font-weight: 500; line-height: 1.2; overflow: hidden; overflow-wrap: anywhere; hyphens: auto;
    display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical;
}
.sp-lamp-state { font-size: 12px; opacity: 0.8; }
.sp-lamp-foot { flex: none; display: flex; justify-content: center; padding: 8px 0 10px; border-top: 1px solid rgba(127, 127, 127, 0.22); background: rgba(127, 127, 127, 0.08); }
.sp-lamp-fader { position: absolute; inset: 0; pointer-events: none; background: rgba(0, 0, 0, 0.55); backdrop-filter: blur(14px); }
.sp-lamp-fader > span { position: absolute; left: 0; right: 0; bottom: 0; background: linear-gradient(180deg, rgba(255, 255, 255, 0.85), rgba(255, 255, 255, 0.45)); }
.sp-lamp-bubble {
    position: absolute; left: 50%; top: -34px; transform: translateX(-50%); z-index: 3; padding: 4px 12px; border-radius: 10px;
    background: var(--sp-text); color: var(--sp-card); font-size: 14px; font-weight: 500; white-space: nowrap; pointer-events: none;
}

/* color wheel */
.sp-light-overlay { z-index: 11; }
.sp-light-body {
    flex: 1 1 auto; overflow-y: auto; display: flex; flex-direction: column; align-items: center; gap: 14px;
    padding: 56px 16px calc(16px + var(--safe-area-inset-bottom, env(safe-area-inset-bottom, 0px)));
}
.sp-wheel {
    flex: none; position: relative; width: min(calc(100vw - 48px), 380px, 46vh); aspect-ratio: 1; border-radius: 50%; touch-action: none; cursor: crosshair;
    box-shadow: 0 2px 16px rgba(0, 0, 0, 0.35);
}
.sp-wheel.color {
    background:
        radial-gradient(closest-side, #fff 0%, rgba(255, 255, 255, 0.75) 25%, rgba(255, 255, 255, 0.5) 50%, rgba(255, 255, 255, 0.25) 75%, rgba(255, 255, 255, 0) 100%),
        conic-gradient(#f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00);
}
.sp-wheel.disabled { opacity: 0.35; pointer-events: none; }
.sp-pin {
    position: absolute; width: 18px; height: 18px; margin: -9px 0 0 -9px; border-radius: 50%; background: var(--sp-pin);
    border: 2px solid rgba(255, 255, 255, 0.9); box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.35), 0 1px 5px rgba(0, 0, 0, 0.4); pointer-events: none;
}
.sp-pin.active { z-index: 2; border-width: 3px; }
.sp-pin-head {
    position: absolute; left: 50%; bottom: 14px; width: 46px; height: 46px; margin-left: -23px; border-radius: 50% 50% 50% 0; transform: rotate(-45deg);
    display: flex; align-items: center; justify-content: center; background: var(--sp-pin); color: #26221c; border: 2px solid #fff;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.45); transform-origin: center;
}
.sp-pin-head > * { transform: rotate(45deg); font-size: 17px; }
.sp-pin.dragging .sp-pin-head { width: 54px; height: 54px; margin-left: -27px; }
.sp-wheel-tabs { display: flex; gap: 14px; }
.sp-wheel-tab { width: 44px; height: 44px; border-radius: 50%; border: 3px solid var(--sp-bg); cursor: pointer; padding: 0; }
.sp-wheel-tab.color { background: radial-gradient(closest-side, #fff, rgba(255, 255, 255, 0)), conic-gradient(#f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00); }
.sp-wheel-tab.white { background: linear-gradient(180deg, #ffb35c, #fff3e2 60%, #dfe9ff); }
.sp-wheel-tab.active { box-shadow: 0 0 0 3px var(--sp-accent); }
.sp-wheel-tab:disabled { opacity: 0.3; cursor: default; }
.sp-light-hint { text-align: center; max-width: 380px; min-height: 34px; }
.sp-light-dim { width: 100%; max-width: 420px; display: flex; align-items: center; gap: 10px; }
.sp-light-dim .sp-dimmer { flex: 1 1 auto; min-width: 0; }
.sp-light-dim .sp-dimmer::-webkit-slider-runnable-track { background: linear-gradient(90deg, var(--sp-accent) var(--sp-value), var(--sp-line) var(--sp-value)); }
.sp-light-dim .sp-dimmer::-moz-range-track { background: linear-gradient(90deg, var(--sp-accent) var(--sp-value), var(--sp-line) var(--sp-value)); }
.sp-light-pct { flex: none; width: 46px; text-align: right; font-variant-numeric: tabular-nums; }
.sp-lamps.strip { position: relative; flex: none; width: 100%; display: flex; gap: 12px; overflow-x: auto; padding: 38px 6px 8px; margin-top: -28px; scrollbar-width: none; }
.sp-lamps.strip::-webkit-scrollbar { display: none; }
.sp-lamps.strip .sp-lamp-cell { flex: 0 0 104px; }

/* save the light */
.sp-dialog-overlay { z-index: 12; align-items: center; justify-content: center; padding: 16px; }
.sp-dialog {
    width: min(420px, 100%); max-height: 100%; overflow-y: auto; display: flex; flex-direction: column; gap: 14px; padding: 20px;
    border-radius: 20px; background: var(--sp-card); color: var(--sp-text); box-shadow: 0 8px 32px rgba(0, 0, 0, 0.4);
}
.sp-zones { display: flex; gap: 8px; overflow-x: auto; scrollbar-width: none; margin: -6px -16px; padding: 2px 16px; }
.sp-zones::-webkit-scrollbar { display: none; }
.sp-zone {
    flex: 0 0 auto; display: inline-flex; align-items: center; gap: 8px; min-height: 40px; max-width: 240px; padding: 0 16px;
    border-radius: 20px; border: 1px solid var(--divider-color); background: var(--card-background-color);
    color: var(--primary-text-color); font: inherit; font-size: 14px; font-weight: 500; white-space: nowrap; cursor: pointer;
}
.sp-zone.active { background: var(--sp-accent); border-color: var(--sp-accent); color: var(--sp-on-accent); }
.sp-zone-scene { overflow: hidden; text-overflow: ellipsis; font-size: 12px; font-weight: 400; opacity: 0.75; }
.sp-zones-edit { padding: 0 12px; color: var(--secondary-text-color); }
.sp-zone-row { display: flex; align-items: center; gap: 12px; min-height: 48px; cursor: pointer; }
.sp-zone-row input { flex: 0 0 auto; width: 20px; height: 20px; accent-color: var(--sp-accent); }
.sp-zone-name { display: block; font-weight: 500; }
.sp-dialog h3 { margin: 0; font-size: 18px; font-weight: 500; }
.sp-dialog .sp-actions { flex-wrap: wrap; }
.sp-dialog .sp-btn { white-space: normal; }
.sp-or { display: flex; align-items: center; gap: 10px; color: var(--sp-muted); font-size: 13px; }
.sp-or::before, .sp-or::after { content: ""; flex: 1; border-top: 1px solid var(--sp-line); }
.sp-changed {
    position: sticky; bottom: calc(12px + var(--safe-area-inset-bottom, env(safe-area-inset-bottom, 0px))); z-index: 4; display: flex; align-items: center; gap: 6px;
    padding: 8px 10px 8px 18px; border-radius: 28px; background: var(--sp-card); border: 1px solid var(--sp-line); box-shadow: 0 4px 16px rgba(0, 0, 0, 0.35);
}
.sp-own-color { height: 40px; border-radius: 12px; border: 1px solid var(--sp-line); }

@media (min-width: 900px) {
    .sp-lamps { grid-template-columns: repeat(auto-fill, minmax(124px, 1fr)); }
    .sp-rooms { gap: 16px; }
    .sp-light-sheet.sp-sheet { width: 520px; }
}
@media (prefers-reduced-motion: reduce) { .sp-lamp, .sp-toggle > span { transition: none; } }
`;
