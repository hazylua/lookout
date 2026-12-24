const DEFAULT_RTSP_PORT = ":554";

const CHANNEL_FORMS: readonly RegExp[] = [
  /([?&]channel=)(\d+)/i,
  /(\/channels\/)(\d+)(?=\d{2}(?:[/?]|$))/i,
  /(\/ch)(\d+)(?=\/)/i,
];

export function findChannel(address: string): number | undefined {
  const channel = findForm(address)?.exec(address)?.[2];
  return channel === undefined ? undefined : Number(channel);
}

export function pickChannel(address: string, channel: number): string {
  const form = findForm(address);
  if (form === undefined) return address;
  return address.replace(form, (_, before: string) => `${before}${channel}`);
}

function findForm(address: string): RegExp | undefined {
  return CHANNEL_FORMS.find((form) => form.test(address));
}

export function isSameCamera(a: string, b: string): boolean {
  if (a === b) return true;
  const channel = findChannel(a);
  return channel !== undefined && channel === findChannel(b) && findHost(a) === findHost(b);
}

function findHost(address: string): string {
  const host = /^rtsps?:\/\/(?:[^@/]*@)?([^/?]+)/i.exec(address)?.[1]?.toLowerCase() ?? "";
  return /:\d+$/.test(host) ? host : host + DEFAULT_RTSP_PORT;
}

export function readChannelNames(answer: string): Map<number, string> {
  const lines = answer.matchAll(/^table\.ChannelTitle\[(\d+)\]\.Name=(.*)$/gm);
  return new Map([...lines].map(([, index, name = ""]) => [Number(index) + 1, name.trim()]));
}

export function readChannelsWithoutPicture(answer: string): Set<number> {
  const lines = answer.matchAll(/^channels\[\d+\]=(\d+)/gm);
  return new Set([...lines].map(([, index]) => Number(index) + 1));
}
