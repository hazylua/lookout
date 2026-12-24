/** `open`: no password is set, and lookout answers only on its own computer. */
export type SessionState = "open" | "signedIn" | "signedOut";

export type SessionReport = { state: SessionState };

export const SESSION_ENDED_CLOSE_CODE = 4001;
