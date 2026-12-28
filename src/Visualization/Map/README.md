# `<juel-map>`

A map with a pin, drawn by [Leaflet](https://leafletjs.com) (bundled: nothing but the map's own pictures is fetched).

```html
<juel-map at="51.4779,-0.0015" zoom="16" label="Village hall">
  <img src="village-hall-map.png" alt="Map: the village hall is on High Street, opposite the church">
</juel-map>
```

The picture inside is what shows wherever a live map can't:

- where Juel isn't loaded;
- on paper, and in a Logbook report;
- with no connection, or when the map service doesn't answer;
- on a page opened from a file, in a sandboxed frame (an editor's preview), or on a made-up address (`.invalid`, `.local`, `.test`). A map service has to be told which website is asking, and those pages can't say.

Everywhere else the live map takes the picture's place, at the picture's size, once it's on the screen.

| Attribute | |
|---|---|
| `at` | The pin's place, `latitude,longitude`; the middle of the map too, unless `center` says another |
| `center` | The middle of the map, with no pin |
| `zoom` | 13 when it isn't given; a street is about 16 |
| `label` | What the place is called: the pin's words, and the map's name to a screen reader |
| `live` | `auto`; `press`: the picture until somebody presses *Show the live map*, so the map service hears nothing about a visitor before then; `off`: only the picture |
| `tiles`, `credit` | Another map service: its `https` address with `{z}`, `{x}` and `{y}` (and your key, if it needs one), and the credit it asks for |
| `provider` | Who draws it: `leaflet`, or one added to `MapProviders` (`Map.ts`) that follows `IMapProvider` |
| `movable` | The pin can be dragged, or put down with a press; `pin-moved` says where (`detail.lat`, `detail.lng`) |

`picture()` gives the map as it's showing, pin and credit included, as a PNG. `getMap()` is Leaflet's own map, once `isReady`.
`--map-pin` is the pin's colour, `--map-ratio` the shape of a map with no picture in it (16 / 9).

`<juel-map-marker>`, `<juel-map-circle>`, `<juel-map-polygon>` and `<juel-map-json>` inside it add to the live map.

## The map's pictures

They come from OpenStreetMap unless `tiles` names another service. [Its rules](https://operations.osmfoundation.org/policies/tiles/)
matter to anybody publishing a page with a map: the credit must stay visible, the page must say who it is (don't set a
`Referrer-Policy` of `no-referrer`), nothing may be fetched ahead or kept for use offline, and it's run on donations, with no
promise that it will be there. A busy website should use a service of its own.
