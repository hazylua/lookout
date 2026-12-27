type Page = { type: string; url: string; webSocketDebuggerUrl: string };

const QUESTION = `(async () => {
  const audio = new AudioContext();
  await new Promise((resolve) => setTimeout(resolve, 500));
  return {
    address: location.href,
    heading: document.querySelector("h1")?.textContent,
    session: await (await fetch("/api/session")).json(),
    audio: audio.state,
    visibility: document.visibilityState,
  };
})()`;

const page = await findPage(process.argv[2] ?? "9222");
const socket = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((resolve) => socket.addEventListener("open", resolve));
const answer = new Promise<string>((resolve) => {
  socket.addEventListener("message", ({ data }) => resolve(String(data)));
});
const params = { expression: QUESTION, awaitPromise: true, returnByValue: true };
socket.send(JSON.stringify({ id: 1, method: "Runtime.evaluate", params }));
const { result } = JSON.parse(await answer) as { result: { result: { value: unknown } } };
console.log(JSON.stringify(result.result.value));
socket.close();

async function findPage(port: string): Promise<Page> {
  for (let tries = 0; tries < 60; tries += 1) {
    const pages = await fetch(`http://127.0.0.1:${port}/json`)
      .then((response) => response.json() as Promise<Page[]>)
      .catch(() => []);
    const found = pages.find(({ type, url }) => type === "page" && url.endsWith(":7878/"));
    if (found !== undefined) return found;
    await Bun.sleep(500);
  }
  throw new Error("lookout's window never opened its page");
}
