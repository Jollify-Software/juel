import { codePage, hasScript, isPreview, readAddress, readHeight, sandboxFor, siteName } from "../../src/Display/Widget/widgetParts";

test("only another website's https address is shown", () => {
    expect(readAddress(" https://www.example.org/book?x=1 ")?.href).toBe("https://www.example.org/book?x=1");
    for (const wrong of [null, "", "book.html", "http://example.org", "//example.org", "javascript:alert(1)", "data:text/html,x", "blob:https://example.org/1", "file:///C:/x", "https://"]) expect(readAddress(wrong)).toBeNull();
    expect(siteName(new URL("https://www.example.org/book"))).toBe("example.org");
});

test("a height is a sensible number of pixels", () => {
    expect([null, "", "tall", "-5", "0", "NaN"].map(readHeight)).toEqual([480, 480, 480, 480, 480, 480]);
    expect(["300", 300.4, "10", "99999"].map(readHeight)).toEqual([300, 300, 40, 4000]);
});

test("nothing in a frame reads this page or takes it elsewhere", () => {
    const here = "https://my.example";
    for (const address of [null, new URL("https://my.example/a"), new URL("https://other.example/")]) expect(sandboxFor(address, here)).not.toMatch(/top-navigation|modals/);
    expect(sandboxFor(null, here)).not.toContain("allow-same-origin");
    expect(sandboxFor(new URL("https://my.example/a"), here)).not.toContain("allow-same-origin");
    expect(sandboxFor(new URL("https://other.example/"), here)).toContain("allow-same-origin");
});

test("only code with a script in it says that scripts run", () => {
    expect(["<p>Hello</p>", "<b>on time = now</b>"].map(hasScript)).toEqual([false, false]);
    expect(["<script src=x></script>", "<p onclick='x()'>", "<a href='javascript:x()'>"].map(hasScript)).toEqual([true, true, true]);
    expect(codePage("<p>Hello</p>")).not.toContain("<script");
    expect(codePage("<script>x()</script>").match(/<script/g)).toHaveLength(2);
});

test("a preview, or a page laid out for paper, isn't live", () => {
    expect(["about:", "blob:", "https:", "http:", "file:"].map(isPreview)).toEqual([true, true, false, false, false]);
});
