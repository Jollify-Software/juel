import L from "leaflet";
import type { MapPlace } from "../mapPlace";
import type { IMapProvider, MapRequest } from "./IMapProvider";

const PinPath = "M14 1C6.8 1 1 6.8 1 14c0 9.4 13 23 13 23s13-13.6 13-23C27 6.8 21.2 1 14 1z";

/** Our own pin: Leaflet's is a picture file, which a page would have to carry. */
export const pinIcon = () => L.divIcon({
    className: "juel-map-pin", iconSize: [28, 38], iconAnchor: [14, 37], popupAnchor: [0, -34],
    html: `<svg viewBox="0 0 28 38" width="28" height="38" aria-hidden="true"><path d="${PinPath}" fill="var(--map-pin, #c62828)" stroke="#fff" stroke-width="2"/><circle cx="14" cy="14" r="4.5" fill="#fff"/></svg>`,
});

const place = (at: L.LatLng): MapPlace => { const w = at.wrap(); return { lat: w.lat, lng: w.lng }; };
const escape = (text: string) => text.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);

/** Leaflet (https://leafletjs.com), bundled, so nothing of it is fetched from another website. */
export class LeafletProvider implements IMapProvider {
    private map!: L.Map;
    private pin?: L.Marker;
    private request!: MapRequest;

    getMap() { return this.map; }

    init(request: MapRequest) {
        this.request = request;
        const { tiles } = request;
        // The wheel scrolls the page until somebody presses the map, and on a touch screen one finger does (two move the map).
        this.map = L.map(request.into, { attributionControl: false, scrollWheelZoom: false, dragging: request.movable || !matchMedia("(pointer: coarse)").matches })
            .setView([request.centre.lat, request.centre.lng], request.zoom);
        this.map.on("focus", () => this.map.scrollWheelZoom.enable()).on("blur", () => this.map.scrollWheelZoom.disable());
        // Leaflet hears its keys on the document, where a page's own would hear them too (`Map.ts` keeps them from it).
        request.into.addEventListener("keydown", this.key);
        const credit = escape(tiles.credit);
        L.control.attribution({ prefix: false }).addTo(this.map);
        let shown = false, failed = 0;
        // The website that asks is named, whatever the page's own rule is (the service's terms). CORS, so `picture` can draw them.
        L.tileLayer(tiles.url, { maxZoom: tiles.maxZoom, crossOrigin: "anonymous", referrerPolicy: "strict-origin-when-cross-origin",
            attribution: tiles.creditUrl ? `<a href="${tiles.creditUrl}" target="_blank" rel="noopener">${credit}</a>` : credit })
            .on("tileload", () => { if (!shown) { shown = true; request.onShown(); } })
            .on("tileerror", () => { if (!shown && ++failed >= 3) request.onFailed(); })
            .addTo(this.map);
        if (request.pin) this.setPin(request.centre);
        if (request.movable) this.map.on("click", e => { this.setPin(place(e.latlng)); request.onPin(place(e.latlng)); });
    }

    private key = (e: KeyboardEvent) => {
        const by = { ArrowLeft: [-80, 0], ArrowRight: [80, 0], ArrowUp: [0, -80], ArrowDown: [0, 80] }[e.key];
        const zoom = /^[+=]$/.test(e.key) ? 1 : /^[-_]$/.test(e.key) ? -1 : 0;
        if (e.altKey || e.ctrlKey || e.metaKey || !by && !zoom) return;
        e.preventDefault();
        if (by) this.map.panBy([by[0], by[1]]);
        else this.map.setZoom(this.map.getZoom() + zoom);
    };

    view() { return { centre: place(this.map.getCenter()), zoom: this.map.getZoom() }; }

    setView(centre: MapPlace, zoom = this.map.getZoom()) { this.map.setView([centre.lat, centre.lng], zoom, { animate: false }); }

    setPin(at: MapPlace) {
        if (this.pin) { this.pin.setLatLng([at.lat, at.lng]); return; }
        const { label, movable } = this.request;
        this.pin = L.marker([at.lat, at.lng], { icon: pinIcon(), title: label, alt: label || "The place", draggable: movable, keyboard: !!label || movable }).addTo(this.map);
        if (label && !movable) this.pin.bindPopup(escape(label));
        this.pin.on("dragend", () => this.request.onPin(place(this.pin!.getLatLng())));
    }

    resized() { this.map.invalidateSize({ animate: false }); }

    async picture(): Promise<Blob> {
        const box = this.request.into.getBoundingClientRect(), canvas = document.createElement("canvas");
        // Leaflet's own pixels: the map may be drawn smaller or larger on the screen than it's laid out.
        const { x: width, y: height } = this.map.getSize(), scale = box.width / width || 1;
        canvas.width = width;
        canvas.height = height;
        const draw = canvas.getContext("2d")!;
        draw.fillStyle = "#e8e8e8";
        draw.fillRect(0, 0, width, height);
        const pictures = Array.from(this.request.into.querySelectorAll<HTMLImageElement>("img.leaflet-tile"));
        await Promise.all(pictures.map(i => i.decode().catch(() => undefined)));
        // A map with holes in it isn't one to keep.
        if (!pictures.length || pictures.some(i => !i.complete || !i.naturalWidth)) throw new Error("Some of the map didn't arrive");
        for (const picture of pictures) {
            const r = picture.getBoundingClientRect();
            draw.drawImage(picture, Math.round((r.left - box.left) / scale), Math.round((r.top - box.top) / scale), Math.round(r.width / scale), Math.round(r.height / scale));
        }
        if (this.pin) {
            const at = this.map.latLngToContainerPoint(this.pin.getLatLng());
            draw.save();
            draw.translate(at.x - 14, at.y - 37);
            const path = new Path2D(PinPath);
            draw.fillStyle = getComputedStyle(this.request.into).getPropertyValue("--map-pin").trim() || "#c62828";
            draw.fill(path);
            draw.lineWidth = 2;
            draw.strokeStyle = "#fff";
            draw.stroke(path);
            draw.beginPath();
            draw.arc(14, 14, 4.5, 0, Math.PI * 2);
            draw.fillStyle = "#fff";
            draw.fill();
            draw.restore();
        }
        // The credit goes with the picture, wherever it's used.
        draw.font = "11px sans-serif";
        const words = this.request.tiles.credit, wide = draw.measureText(words).width + 10;
        draw.fillStyle = "rgba(255, 255, 255, .85)";
        draw.fillRect(width - wide, height - 17, wide, 17);
        draw.fillStyle = "#333";
        draw.fillText(words, width - wide + 5, height - 5);
        return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("The map couldn't be drawn as a picture")), "image/png"));
    }

    remove() { this.request.into.removeEventListener("keydown", this.key); this.map.remove(); this.pin = undefined; }
}
