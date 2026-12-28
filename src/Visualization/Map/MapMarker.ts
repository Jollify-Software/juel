import { customElement, property } from "lit/decorators";
import { ArrayConverter } from "../../_Converters/ArrayConverter";
import L from "leaflet";
import { JuelMapObject } from "./JuelMapObject";
import { pinIcon } from "./Providers/LeafletProvider";

@customElement("juel-map-marker")
export class JuelMapMarker extends JuelMapObject {

    @property({ converter: ArrayConverter() }) points: number[];

    marker: L.Marker;

    ready(map: L.Map): void {
        if (!map) return;
        this.marker = L.marker(this.points as any, { icon: pinIcon() }).addTo(map);
        this.bindPopup(this.marker);
    }
}
