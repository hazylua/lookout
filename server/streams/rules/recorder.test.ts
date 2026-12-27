import { expect, test } from "bun:test";

import {
  findChannel,
  isSameCamera,
  pickChannel,
  readChannelNames,
  readChannelsWithoutPicture,
} from "./recorder";

const INTELBRAS = "rtsp://admin:a%2Fb@192.168.1.20:554/cam/realmonitor?channel=7&subtype=0";
const HIKVISION = "rtsp://admin:pw@192.168.1.3/Streaming/Channels/1201?transportmode=unicast";

test.each([
  [INTELBRAS, 7, "rtsp://admin:a%2Fb@192.168.1.20:554/cam/realmonitor?channel=12&subtype=0"],
  [HIKVISION, 12, HIKVISION],
  ["rtsp://10.0.0.2/h264/ch3/main/av_stream", 3, "rtsp://10.0.0.2/h264/ch12/main/av_stream"],
])("finds the channel in %p and changes only it", (address, channel, twelfth) => {
  expect(findChannel(address)).toBe(channel);
  expect(pickChannel(address, 12)).toBe(twelfth);
});

test("finds no channel in a single camera's address", () => {
  expect(findChannel("rtsp://192.168.1.9:554/stream1")).toBeUndefined();
});

test("knows a camera by its recorder and channel, whatever the login or size", () => {
  const small = "rtsp://viewer:x@192.168.1.20/cam/realmonitor?channel=7&subtype=1";
  expect(isSameCamera(INTELBRAS, small)).toBe(true);
  expect(isSameCamera(INTELBRAS, pickChannel(small, 8))).toBe(false);
  expect(isSameCamera(INTELBRAS, small.replace("1.20", "1.40"))).toBe(false);
});

test("reads the recorder's names and the channels that lost their picture", () => {
  const names = "table.ChannelTitle[0].Name=Portão 1\r\ntable.ChannelTitle[1].Name=\r\n";
  expect([...readChannelNames(names)]).toEqual([
    [1, "Portão 1"],
    [2, ""],
  ]);
  expect([...readChannelsWithoutPicture("channels[0]=3\r\nchannels[1]=7\r\n")]).toEqual([4, 8]);
  expect(readChannelsWithoutPicture("Error: No Events").size).toBe(0);
});
