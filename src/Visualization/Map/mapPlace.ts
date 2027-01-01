// What a <juel-map> is told, read: a place, a zoom, where its pictures of the map come from, and whether this page may show a live one.

export interface MapPlace { lat: number; lng: number }

/** "51.4779, -0.0015" or "51.4779 -0.0015" as a place on the Earth, or null. */
export function readPlace(text: string | null | undefined): MapPlace | null {
    const m = /^\s*(-?\d+(?:\.\d+)?)\s*[,\s]\s*(-?\d+(?:\.\d+)?)\s*$/.exec(text ?? "");
    if (!m) return null;
    const lat = Number(m[1]), lng = Number(m[2]);
    return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null;
}

/** A place as it's written, to about a metre. */
export const placeText = (place: MapPlace) => `${Number(place.lat.toFixed(5))},${Number(place.lng.toFixed(5))}`;

/** Where the map's pictures (tiles) come from. */
export interface MapTiles { url: string; credit: string; creditUrl?: string; maxZoom: number }

/** OpenStreetMap's own, the default. Its rules: https://operations.osmfoundation.org/policies/tiles/ (the credit must show, and no copies are kept to use offline). */
export const OpenStreetMap: MapTiles = {
    url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
    credit: "© OpenStreetMap contributors",
    creditUrl: "https://www.openstreetmap.org/copyright",
    maxZoom: 19,
};

/** `tiles` and `credit` as written: another service's address (https, with {z}, {x} and {y}) and its credit, else OpenStreetMap's. */
export function readTiles(url: string | null | undefined, credit?: string | null): MapTiles {
    const address = (url ?? "").trim();
    if (!/^https:\/\//i.test(address) || !["{z}", "{x}", "{y}"].every(part => address.includes(part))) return OpenStreetMap;
    return { url: address, credit: (credit ?? "").trim() || OpenStreetMap.credit, maxZoom: 19 };
}

/**
 * Whether a page at this address can show a live map. A map service has to be told which website is asking: a page opened from
 * a file, one shut in a sandbox (an editor's preview) and an app's made-up address can't say, and OpenStreetMap sends those
 * pictures of the words "Access blocked". They keep the picture they came with.
 */
export function canBeLive(page: { protocol: string; hostname: string; origin: string }): boolean {
    if (!/^https?:$/.test(page.protocol) || page.origin === "null") return false;
    return !/(^|\.)(invalid|test|example|local|internal)$/i.test(page.hostname);
}
