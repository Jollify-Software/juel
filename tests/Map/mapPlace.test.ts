import { canBeLive, OpenStreetMap, placeText, readPlace, readTiles } from "../../src/Visualization/Map/mapPlace";

test("a place, as it's written", () => {
    expect(readPlace("51.4779,-0.0015")).toEqual({ lat: 51.4779, lng: -0.0015 });
    expect(readPlace(" 51.4779 , 0.0015 ")).toEqual({ lat: 51.4779, lng: 0.0015 });
    expect(readPlace("51.4779 -0.0015")).toEqual({ lat: 51.4779, lng: -0.0015 });
    for (const wrong of [null, "", "51.4779", "91,0", "0,181", "here,there", "1,2,3"]) expect(readPlace(wrong)).toBeNull();
    expect(placeText({ lat: 51.4778912, lng: -0.0014812 })).toBe("51.47789,-0.00148");
});

test("another map service, or OpenStreetMap's own", () => {
    expect(readTiles(null)).toBe(OpenStreetMap);
    expect(readTiles("https://maps.example/{z}/{x}/{y}.png?key=1", "© Somebody")).toEqual({ url: "https://maps.example/{z}/{x}/{y}.png?key=1", credit: "© Somebody", maxZoom: 19 });
    expect(readTiles("http://maps.example/{z}/{x}/{y}.png")).toBe(OpenStreetMap);
    expect(readTiles("javascript:alert(1)//{z}{x}{y}")).toBe(OpenStreetMap);
    expect(readTiles("https://maps.example/{z}/{x}.png")).toBe(OpenStreetMap);
});

test("a page that can't say who it is keeps its picture", () => {
    const page = (address: string, origin?: string) => { const u = new URL(address); return { protocol: u.protocol, hostname: u.hostname, origin: origin ?? u.origin }; };
    expect(canBeLive(page("https://hall.example.org/find-us/"))).toBe(true);
    expect(canBeLive(page("http://localhost:8040/"))).toBe(true);
    expect(canBeLive(page("file:///C:/talk/index.html"))).toBe(false);
    expect(canBeLive(page("https://hall.example.org/", "null"))).toBe(false);
    expect(canBeLive(page("https://package.jollify.invalid/"))).toBe(false);
});
