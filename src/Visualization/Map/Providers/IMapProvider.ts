import type { MapPlace, MapTiles } from "../mapPlace";

/** What a provider is asked to draw. */
export interface MapRequest {
    /** Where it's drawn: an empty element that fills the map. */
    into: HTMLElement;
    centre: MapPlace;
    zoom: number;
    tiles: MapTiles;
    /** A pin at the centre, and its words. */
    pin: boolean;
    label: string;
    /** The pin can be dragged, and a press on the map moves it there. */
    movable: boolean;
    onPin(place: MapPlace): void;
    /** The map has a picture to show; or none of its pictures came. */
    onShown(): void;
    onFailed(): void;
}

/** Draws a map. Leaflet is the default; `MapProviders` (Map.ts) has the others by name. */
export interface IMapProvider {
    init(request: MapRequest): void;
    /** The provider's own map, for `<juel-map-marker>` and the like. */
    getMap(): any;
    view(): { centre: MapPlace; zoom: number };
    setView(centre: MapPlace, zoom?: number): void;
    setPin(place: MapPlace): void;
    /** The element changed size. */
    resized(): void;
    /** What it shows now as a picture, with its pin and credit. */
    picture(): Promise<Blob>;
    remove(): void;
}
