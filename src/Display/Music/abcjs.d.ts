// abcjs's drawing function on its own (the package's index.js also brings its player and editor).
declare module "abcjs/src/api/abc_tunebook_svg" {
    export default function renderAbc(output: HTMLElement | string, abc: string, params?: Record<string, unknown>): Array<{ warnings?: string[] }>;
}
