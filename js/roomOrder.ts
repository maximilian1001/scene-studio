// Added by maximilian1001 (2026): order of the rooms in the room view - the one of Home Assistant (floors, in
// them the areas) or an own one. No React here (tests: roomOrder.test.ts).

export type OrderMode = "ha" | "custom";

export type RoomOrder = {mode: OrderMode, order: Array<string>};

/** Rooms under one heading; without ``name`` there is no heading. */
export type RoomGroup<T> = {key: string, name?: string, rooms: Array<T>};

/** ``all`` with the ids of ``moved`` in their new order, on the places these had before. The others stay where they are. */
export function moveWithin(all: Array<string>, moved: Array<string>): Array<string> {
    const next = moved.filter(id => all.includes(id));
    return all.map(id => (next.includes(id) ? id : null)).reduce<{ids: Array<string>, i: number}>((acc, id, at) => {
        acc.ids.push(id === null ? all[at] : next[acc.i]);
        return {ids: acc.ids, i: acc.i + (id === null ? 0 : 1)};
    }, {ids: [], i: 0}).ids;
}

/** ``ids`` with ``id`` on the place of ``target``. */
export function moveTo(ids: Array<string>, id: string, target: string): Array<string> {
    const from = ids.indexOf(id);
    const to = ids.indexOf(target);
    if (from < 0 || to < 0 || from === to) {
        return ids;
    }
    const next = [...ids];
    next.splice(from, 1);
    next.splice(to, 0, id);
    return next;
}

/** @param areaIds all areas in the order of Home Assistant */
export function orderRooms<T extends {id: string}>(
    rooms: Array<T>, order: RoomOrder, areaIds: Array<string>, hass: any, otherName: string
): Array<RoomGroup<T>> {
    const place = (ids: Array<string>, id: string) => (ids.includes(id) ? ids.indexOf(id) : ids.length);
    const sorted = [...rooms].sort((a, b) => place(areaIds, a.id) - place(areaIds, b.id));
    const floors: Array<any> = Object.values(hass?.floors ?? {});
    const floorOf = (room: T) => floors.find(f => f.floor_id === hass?.areas?.[room.id]?.floor_id)?.floor_id;
    const groups: Array<RoomGroup<T>> = [
        ...floors.map(f => ({key: f.floor_id, name: f.name, rooms: sorted.filter(r => floorOf(r) === f.floor_id)})),
        {key: "", name: otherName, rooms: sorted.filter(r => !floorOf(r))}
    ].filter(g => g.rooms.length > 0);
    if (order.mode === "custom") {
        // new rooms go to the end
        return [{key: "custom", rooms: groups.flatMap(g => g.rooms).sort((a, b) => place(order.order, a.id) - place(order.order, b.id))}];
    }
    return groups.length > 1 ? groups : groups.map(({key, rooms: r}) => ({key, rooms: r}));
}
