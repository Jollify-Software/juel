import { MessageBoxButtons } from "./MessageBoxButtons";
import { MessageBoxIcon } from "./MessageBoxIcon";
import { MessageBoxDefaultButton } from "./MessageBoxDefaultButtons";
import { MessageBoxPrompt } from "./MessageBoxPrompt";

export interface MessageBoxArgs {
    title: string;
    text: string;
    close?: boolean;
    buttons?: MessageBoxButtons;
    labels?: { [id: string]: string };
    /**
     * A button's colour, by the same names as `labels` (`{ no: "primary" }`), as `<juel-button type>` takes it.
     * YesNo's and YesNoCancel's "no" is red ("danger") unless given: right for "Delete", wrong for a second good choice.
     */
    types?: { [id: string]: string };
    icon?: MessageBoxIcon;
    prompt?: MessageBoxPrompt;
    attr?: { [id: string]: string };
    value?: any;
}