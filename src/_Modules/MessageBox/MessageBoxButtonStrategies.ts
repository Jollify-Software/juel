import { MessageBoxButtons } from './MessageBoxButtons';
import { MessageBoxResultStatus } from './MessageBoxResultStatus';
import { MessageBoxArgs } from './MessageBoxArgs';
import { MessageBoxResult } from './MessageBoxResult';
import { ElementFromHtml } from '../../_Utils/dom/ElementFromHtml';
import { EscapeHtml } from '../../_Utils/EscapeHtml';

var MessageBoxButtonStrategies: {[id: number]: (args: MessageBoxArgs, msgBox: HTMLElement, resolve: (value: MessageBoxResult) => void, resect: (reason?: any) => void ) => void } = {};

function GetLabel(args: MessageBoxArgs, name: string, label: string) {
    // Was hardcoded to args.labels["ok"] regardless of which button's name
    // was actually requested, so custom labels/`{ yes, no, ... }` etc. only
    // ever worked (by coincidence) for the "ok" button — every other one
    // rendered the literal string "undefined".
    let value = args.labels && name in args.labels ? args.labels[name] : label;
    return EscapeHtml(value);
}

/** The button's colour: the caller's (`args.types`), else the usual one. */
function GetType(args: MessageBoxArgs, name: string, type: string) {
    return EscapeHtml(args.types && args.types[name] ? args.types[name] : type);
}

/**
 * Calls `answer` for a key pressed and let go in the box. Letting go of the key that opened it isn't an answer: Escape in a
 * form that asks before closing opened the question and dismissed it with the same press, so it was never seen.
 */
function OnKey(element: Element, takes: (e: KeyboardEvent) => boolean, answer: () => void) {
    let pressed: string | null = null;
    element.addEventListener("keydown", (e: KeyboardEvent) => {
        // Held down since before the box opened: still the press that opened it.
        if (!e.repeat) pressed = e.key;
    });
    element.addEventListener("keyup", (e: KeyboardEvent) => {
        if (pressed === e.key && takes(e)) answer();
        pressed = null;
    });
}

MessageBoxButtonStrategies[MessageBoxButtons.OK] = function(args, msgBox, resolve, reject) {
    let lbl = GetLabel(args, "ok", "OK");
    let okBtn = ElementFromHtml(`<juel-button type="primary" label="${lbl}"></juel-button>`);
    let okClick = () => {
        resolve({ status: MessageBoxResultStatus.OK, value: args.value });
        msgBox.remove();
    };
    okBtn.addEventListener("button-clicked", okClick);
    OnKey(okBtn, () => true, okClick);
    msgBox.querySelector("#dialog-footer").append(okBtn);
}
MessageBoxButtonStrategies[MessageBoxButtons.OKCancel] = function(args, msgBox, resolve, reject) {
    let lbl = GetLabel(args, "ok", "OK");
    let lbl2 = GetLabel(args, "cancel", "Cancel");
    let cancelBtn = ElementFromHtml(`<juel-button id="cancel" type="secondary" render-style="outline" label="${lbl2}"></juel-button>`);
    let okBtn = ElementFromHtml(`<juel-button id="ok" type="primary" label="${lbl}"></juel-button>`);
    let okClick = () => {
        resolve({ status: MessageBoxResultStatus.OK, value: args.value });
        msgBox.remove();
    };
    let cancelClick = () => {
        resolve({ status: MessageBoxResultStatus.Cancel });
        msgBox.remove();
    };
    OnKey(msgBox.querySelector('#dialog'), e => e.key == "Escape", cancelClick);
    okBtn.addEventListener("button-clicked", okClick);
    cancelBtn.addEventListener("button-clicked", cancelClick);
    msgBox.querySelector("#dialog-footer").append(cancelBtn, okBtn);
}
MessageBoxButtonStrategies[MessageBoxButtons.Success] = function(args, msgBox, resolve, reject) {
    let lbl = GetLabel(args, "success", "Success");
    let okBtn = ElementFromHtml(`<juel-button type="success" label="${lbl}"></juel-button>`);
    let okClick = () => {
        resolve({ status: MessageBoxResultStatus.OK, value: args.value });
        msgBox.remove();
    };
    okBtn.addEventListener("button-clicked", okClick);
    msgBox.querySelector("#dialog-footer").append(okBtn);
}
MessageBoxButtonStrategies[MessageBoxButtons.YesNo] = function(args, msgBox, resolve, reject) {
    let lbl = GetLabel(args, "yes", "Yes");
    let lbl2 = GetLabel(args, "no", "No");
    let noBtn = ElementFromHtml(`<juel-button id="no" type="${GetType(args, "no", "danger")}" render-style="outline" label="${lbl2}"></juel-button>`);
    let yesBtn = ElementFromHtml(`<juel-button id="yes" type="${GetType(args, "yes", "success")}" label="${lbl}"></juel-button>`);
    let yesClick = () => {
        resolve({ status: MessageBoxResultStatus.Yes, value: args.value });
        msgBox.remove();
    };
    let noClick = () => {
        resolve({ status: MessageBoxResultStatus.No, value: args.value });
        msgBox.remove();
    };
    yesBtn.addEventListener("button-clicked", yesClick);
    noBtn.addEventListener("button-clicked", noClick);
    msgBox.querySelector("#dialog-footer").append(noBtn, yesBtn);
}
MessageBoxButtonStrategies[MessageBoxButtons.YesNoCancel] = function(args, msgBox, resolve, reject) {
    let lbl = GetLabel(args, "yes", "Yes");
    let lbl2 = GetLabel(args, "no", "No");
    let lbl3 = GetLabel(args, "cancel", "Cancel");
    let cancelBtn = ElementFromHtml(`<juel-button id="cancel" type="secondary" render-style="outline" label="${lbl3}"></juel-button>`);
    let noBtn = ElementFromHtml(`<juel-button id="no" type="${GetType(args, "no", "danger")}" render-style="outline" label="${lbl2}"></juel-button>`);
    let yesBtn = ElementFromHtml(`<juel-button id="yes" type="${GetType(args, "yes", "success")}" label="${lbl}"></juel-button>`);
    let yesClick = () => {
        resolve({ status: MessageBoxResultStatus.Yes, value: args.value });
        msgBox.remove();
    };
    let cancelClick = () => {
        resolve({ status: MessageBoxResultStatus.Cancel, value: args.value });
        msgBox.remove();
    };
    OnKey(msgBox.querySelector('#dialog'), e => e.key == "Escape", cancelClick);
    yesBtn.addEventListener("button-clicked", yesClick);
    noBtn.addEventListener("button-clicked", () => {
        resolve({ status: MessageBoxResultStatus.No });
        msgBox.remove();
    });
    cancelBtn.addEventListener("button-clicked", cancelClick);
    msgBox.querySelector("#dialog-footer").append(cancelBtn, noBtn, yesBtn);
}
MessageBoxButtonStrategies[MessageBoxButtons.RetryCancel] = function(args, msgBox, resolve, reject) {
    let lbl = GetLabel(args, "retry", "Retry");
    let lbl2 = GetLabel(args, "cancel", "Cancel");
    let cancelBtn = ElementFromHtml(`<juel-button id="cancel" type="secondary" render-style="outline" label="${lbl2}"></juel-button>`);
    let retryBtn = ElementFromHtml(`<juel-button id="retry" type="primary" label="${lbl}"></juel-button>`);
    let retryClick = () => {
        resolve({ status: MessageBoxResultStatus.Yes, value: args.value });
        msgBox.remove();
    };
    let cancelClick = () => {
        resolve({ status: MessageBoxResultStatus.Cancel, value: args.value });
        msgBox.remove();
    };
    OnKey(msgBox.querySelector('#dialog'), e => e.key == "Escape", cancelClick);
    retryBtn.addEventListener("button-clicked", retryClick);
    cancelBtn.addEventListener("button-clicked", cancelClick);
    msgBox.querySelector("#dialog-footer").append(cancelBtn, retryBtn);
}
MessageBoxButtonStrategies[MessageBoxButtons.AbortRetryIgnore] = function(args, msgBox, resolve, reject) {
    let lbl = GetLabel(args, "abort", "Abort");
    let lbl2 = GetLabel(args, "retry", "Retry");
    let lbl3 = GetLabel(args, "cancel", "Cancel");
    let cancelBtn = ElementFromHtml(`<juel-button id="cancel" type="secondary" render-style="outline" label="${lbl3}"></juel-button>`);
    let abortBtn = ElementFromHtml(`<juel-button id="abort" type="danger" render-style="outline" label="${lbl}"></juel-button>`);
    let retryBtn = ElementFromHtml(`<juel-button id="retry" type="primary" label="${lbl2}"></juel-button>`);
    let retryClick = () => {
        resolve({ status: MessageBoxResultStatus.Yes, value: args.value });
        msgBox.remove();
    };
    let cancelClick = () => {
        resolve({ status: MessageBoxResultStatus.Cancel, value: args.value });
        msgBox.remove();
    };

    abortBtn.addEventListener("button-clicked", () => {
        resolve({ status: MessageBoxResultStatus.No });
        msgBox.remove();
    });
    OnKey(msgBox.querySelector('#dialog'), e => e.key == "Escape", cancelClick);
    retryBtn.addEventListener("button-clicked", retryClick);
    cancelBtn.addEventListener("button-clicked", cancelClick);
    msgBox.querySelector("#dialog-footer").append(abortBtn, cancelBtn, retryBtn);
}
export default MessageBoxButtonStrategies;
