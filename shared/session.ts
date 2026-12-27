export type SessionState = "noPassword" | "signedIn" | "signedOut";

export type SessionReport = { state: SessionState; isDesktop: boolean };

export type NetworkAddresses = { addresses: string[] };

export const MIN_PASSWORD_LENGTH = 15;
export const MAX_PASSWORD_LENGTH = 1024;

export const SESSION_ENDED_CLOSE_CODE = 4001;
