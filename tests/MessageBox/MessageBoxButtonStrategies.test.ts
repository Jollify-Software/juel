import MessageBoxButtonStrategies from "../../src/_Modules/MessageBox/MessageBoxButtonStrategies";
import { MessageBoxButtons } from "../../src/_Modules/MessageBox/MessageBoxButtons";
import { MessageBoxResultStatus } from "../../src/_Modules/MessageBox/MessageBoxResultStatus";
import { MessageBoxArgs } from "../../src/_Modules/MessageBox/MessageBoxArgs";

function createMsgBox(): HTMLElement {
    let msgBox = document.createElement("div");
    msgBox.id = "overlay";
    msgBox.innerHTML = `<div id="dialog"><div id="dialog-title"><span></span></div><div id="dialog-body"><div id="dialog-content"></div></div><div id="dialog-footer"></div></div>`;
    document.body.append(msgBox);
    return msgBox;
}

function click(el: Element) {
    el.dispatchEvent(new CustomEvent("button-clicked"));
}

describe("MessageBoxButtonStrategies", () => {
    let msgBox: HTMLElement;
    let args: MessageBoxArgs;
    let resolve: jest.Mock;
    let reject: jest.Mock;

    beforeEach(() => {
        document.body.innerHTML = "";
        msgBox = createMsgBox();
        args = { title: "Title", text: "Text", value: "the-value" };
        resolve = jest.fn();
        reject = jest.fn();
    });

    test("OK renders a single button that resolves with OK status and removes the overlay", () => {
        MessageBoxButtonStrategies[MessageBoxButtons.OK](args, msgBox, resolve, reject);

        let okBtn = msgBox.querySelector("#dialog-footer juel-button");
        expect(okBtn).not.toBeNull();

        click(okBtn);

        expect(resolve).toHaveBeenCalledWith({ status: MessageBoxResultStatus.OK, value: "the-value" });
        expect(document.body.contains(msgBox)).toBe(false);
    });

    test("OKCancel renders well-formed markup for both buttons (regression: unterminated label attribute)", () => {
        MessageBoxButtonStrategies[MessageBoxButtons.OKCancel](args, msgBox, resolve, reject);

        let okBtn = msgBox.querySelector("#ok");
        let cancelBtn = msgBox.querySelector("#cancel");
        expect(okBtn).not.toBeNull();
        expect(cancelBtn).not.toBeNull();
        expect(cancelBtn.getAttribute("label")).toBe("Cancel");
    });

    test.each([MessageBoxButtons.YesNo, MessageBoxButtons.YesNoCancel])("types gives a button its colour; without it No stays red (%s)", buttons => {
        MessageBoxButtonStrategies[buttons](args, msgBox, resolve, reject);
        expect([msgBox.querySelector("#yes").getAttribute("type"), msgBox.querySelector("#no").getAttribute("type")]).toEqual(["success", "danger"]);

        msgBox.querySelector("#dialog-footer").innerHTML = "";
        MessageBoxButtonStrategies[buttons]({ ...args, types: { no: "primary" } }, msgBox, resolve, reject);
        expect([msgBox.querySelector("#yes").getAttribute("type"), msgBox.querySelector("#no").getAttribute("type")]).toEqual(["success", "primary"]);
    });

    test("OKCancel: clicking cancel resolves with Cancel status", () => {
        MessageBoxButtonStrategies[MessageBoxButtons.OKCancel](args, msgBox, resolve, reject);

        click(msgBox.querySelector("#cancel"));

        expect(resolve).toHaveBeenCalledWith({ status: MessageBoxResultStatus.Cancel });
        expect(document.body.contains(msgBox)).toBe(false);
    });

    test("OKCancel: pressing Escape inside the dialog resolves with Cancel status", () => {
        MessageBoxButtonStrategies[MessageBoxButtons.OKCancel](args, msgBox, resolve, reject);

        const dialog = msgBox.querySelector("#dialog");
        dialog.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
        dialog.dispatchEvent(new KeyboardEvent("keyup", { key: "Escape" }));

        expect(resolve).toHaveBeenCalledWith({ status: MessageBoxResultStatus.Cancel });
    });

    test.each([MessageBoxButtons.YesNoCancel, MessageBoxButtons.RetryCancel, MessageBoxButtons.AbortRetryIgnore])("Escape cancels every box with a Cancel button, but not the press that opened it (%s)", buttons => {
        MessageBoxButtonStrategies[buttons](args, msgBox, resolve, reject);

        const dialog = msgBox.querySelector("#dialog");
        dialog.dispatchEvent(new KeyboardEvent("keyup", { key: "Escape" }));
        expect(resolve).not.toHaveBeenCalled();
        dialog.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
        dialog.dispatchEvent(new KeyboardEvent("keyup", { key: "Escape" }));

        expect(resolve).toHaveBeenCalledTimes(1);
        expect(resolve).toHaveBeenCalledWith({ status: MessageBoxResultStatus.Cancel, value: "the-value" });
        expect(document.body.contains(msgBox)).toBe(false);
    });

    test("YesNo has no Cancel, so Escape isn't an answer", () => {
        MessageBoxButtonStrategies[MessageBoxButtons.YesNo](args, msgBox, resolve, reject);

        const dialog = msgBox.querySelector("#dialog");
        dialog.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
        dialog.dispatchEvent(new KeyboardEvent("keyup", { key: "Escape" }));

        expect(resolve).not.toHaveBeenCalled();
    });

    test("OKCancel: letting go of the Escape that opened it, or holding it down, isn't an answer", () => {
        MessageBoxButtonStrategies[MessageBoxButtons.OKCancel](args, msgBox, resolve, reject);

        const dialog = msgBox.querySelector("#dialog");
        dialog.dispatchEvent(new KeyboardEvent("keyup", { key: "Escape" }));
        dialog.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", repeat: true }));
        dialog.dispatchEvent(new KeyboardEvent("keyup", { key: "Escape" }));

        expect(resolve).not.toHaveBeenCalled();
    });

    test("OK: letting go of the key that opened it isn't an answer; a press in the box is", () => {
        MessageBoxButtonStrategies[MessageBoxButtons.OK](args, msgBox, resolve, reject);

        const ok = msgBox.querySelector("juel-button");
        ok.dispatchEvent(new KeyboardEvent("keyup", { key: "Enter" }));
        expect(resolve).not.toHaveBeenCalled();
        ok.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
        ok.dispatchEvent(new KeyboardEvent("keyup", { key: "Enter" }));
        expect(resolve).toHaveBeenCalledTimes(1);
    });

    test("YesNo: clicking yes resolves with Yes status and the current value", () => {
        MessageBoxButtonStrategies[MessageBoxButtons.YesNo](args, msgBox, resolve, reject);

        click(msgBox.querySelector("#yes"));

        expect(resolve).toHaveBeenCalledWith({ status: MessageBoxResultStatus.Yes, value: "the-value" });
    });

    test("YesNo: clicking no resolves with No status", () => {
        MessageBoxButtonStrategies[MessageBoxButtons.YesNo](args, msgBox, resolve, reject);

        click(msgBox.querySelector("#no"));

        expect(resolve).toHaveBeenCalledWith({ status: MessageBoxResultStatus.No, value: "the-value" });
    });

    test("YesNoCancel renders three distinct buttons that each resolve independently", () => {
        MessageBoxButtonStrategies[MessageBoxButtons.YesNoCancel](args, msgBox, resolve, reject);

        expect(msgBox.querySelectorAll("#dialog-footer juel-button").length).toBe(3);

        click(msgBox.querySelector("#cancel"));
        expect(resolve).toHaveBeenCalledWith({ status: MessageBoxResultStatus.Cancel, value: "the-value" });
    });

    test("YesNo: custom labels apply to their own button, not just 'ok' (regression: GetLabel ignored which button name was requested)", () => {
        args.labels = { yes: "Confirm", no: "Deny" };
        MessageBoxButtonStrategies[MessageBoxButtons.YesNo](args, msgBox, resolve, reject);

        expect(msgBox.querySelector("#yes").getAttribute("label")).toBe("Confirm");
        expect(msgBox.querySelector("#no").getAttribute("label")).toBe("Deny");
    });

    test("OKCancel: a label containing HTML-special characters is escaped, not injected as markup (regression: unescaped interpolation into an HTML string)", () => {
        args.labels = { ok: `"><img src=x onerror=alert(1)>` };
        MessageBoxButtonStrategies[MessageBoxButtons.OKCancel](args, msgBox, resolve, reject);

        let okBtn = msgBox.querySelector("#ok");
        expect(okBtn).not.toBeNull();
        expect(msgBox.querySelector("img")).toBeNull();
        expect(okBtn.getAttribute("label")).toBe(`"><img src=x onerror=alert(1)>`);
    });
});
