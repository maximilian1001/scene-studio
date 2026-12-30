// Added by maximilian1001 (2026): sends changes made with a finger (sliders, color wheel) to the lights.
// A drag makes far more changes than a bridge can take: per light only the newest one is kept, lights
// take turns, and a slow integration is not flooded (Hue: about ten commands per second).

type Lane = {pending: Map<string, any>, inFlight: number, timer: ReturnType<typeof setTimeout> | null};
export type LaneSettings = {gap: number, parallel: number};

const HUE: LaneSettings = {gap: 100, parallel: 3};
const OTHER: LaneSettings = {gap: 40, parallel: 6};

export class LightSender {
    private lanes: {[platform: string]: Lane} = {};

    constructor(
        private send: (entityId: string, data: any) => Promise<unknown>,
        private platformOf: (entityId: string) => string,
        private settingsOf: (platform: string) => LaneSettings = (p) => (p === "hue" ? HUE : OTHER)
    ) {}

    push(entityId: string, data: any): void {
        const platform = this.platformOf(entityId);
        const lane = this.lanes[platform] ??= {pending: new Map(), inFlight: 0, timer: null};
        const old = {...lane.pending.get(entityId)};
        if (data.hs_color) {
            delete old.color_temp_kelvin;
        }
        if (data.color_temp_kelvin) {
            delete old.hs_color;
        }
        // a light that is waiting keeps its turn
        lane.pending.set(entityId, {...old, ...data});
        this.pump(platform);
    }

    /** Forget what is still waiting for a light (it is switched off). */
    drop(entityId: string): void {
        this.lanes[this.platformOf(entityId)]?.pending.delete(entityId);
    }

    private pump(platform: string): void {
        const lane = this.lanes[platform];
        const {gap, parallel} = this.settingsOf(platform);
        if (lane.timer !== null || lane.inFlight >= parallel || lane.pending.size === 0) {
            return;
        }
        const [entityId, data] = lane.pending.entries().next().value!;
        lane.pending.delete(entityId);
        lane.inFlight++;
        const done = () => {
            lane.inFlight--;
            this.pump(platform);
        };
        this.send(entityId, data).then(done, done);
        lane.timer = setTimeout(() => {
            lane.timer = null;
            this.pump(platform);
        }, gap);
    }
}
