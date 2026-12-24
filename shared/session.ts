export type SessionState = "noPassword" | "signedIn" | "signedOut";

export type SessionReport = { state: SessionState };

export const SESSION_ENDED_CLOSE_CODE = 4001;
