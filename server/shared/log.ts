type Level = "info" | "warn" | "error";
type Fields = Readonly<Record<string, unknown>>;

function write(level: Level, event: string, fields: Fields) {
  console.error(JSON.stringify({ time: new Date().toISOString(), level, event, ...fields }));
}

export const log = {
  info: (event: string, fields: Fields = {}) => write("info", event, fields),
  warn: (event: string, fields: Fields = {}) => write("warn", event, fields),
  error: (event: string, fields: Fields = {}) => write("error", event, fields),
};
