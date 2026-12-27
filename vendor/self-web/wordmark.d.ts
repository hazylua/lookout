export type WordmarkShape = { part: "hazy" | "lua" | "scheme" | "scheme-end" | "name-start" | "name-end" | "caret"; d: string };

export declare function composeWordmark(address: string): { viewBox: string; shapes: WordmarkShape[] };

export declare function wordmarkMarkup(address: string): string;
