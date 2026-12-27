import { expect, test } from "bun:test";

import { answerDigestChallenge } from "./digest";

const REQUEST = {
  method: "GET",
  path: "/dir/index.html",
  user: "Mufasa",
  clientNonce: "f2/wE4q74E6zIJEtWaHKaf5wv/H5QzzpXusqGemxURZJ",
};

test("answers the challenge in RFC 7616's example", () => {
  const answer = answerDigestChallenge(
    'Digest realm="http-auth@example.org", qop="auth, auth-int", algorithm=MD5, nonce="7ypf/xlj9XXwfDPEoM4URrv/xwf94BcCAzFZH4GiTo0v", opaque="FQhe/qaU925kfnzjCev0ciny7QMkPqMAFRtzCUYo5tdS"',
    { ...REQUEST, password: "Circle of Life" },
  );
  expect(answer).toContain('response="8ca523f5e9506fed4657c9700eebdbec"');
  expect(answer).toContain('opaque="FQhe/qaU925kfnzjCev0ciny7QMkPqMAFRtzCUYo5tdS"');
});

test("answers a challenge without qop as RFC 2069 did", () => {
  const answer = answerDigestChallenge('Digest realm="r", nonce="n"', {
    ...REQUEST,
    password: "p",
  });
  expect(answer).not.toContain("qop");
});

test("never answers a challenge that would send the password itself", () => {
  expect(answerDigestChallenge('Basic realm="r"', { ...REQUEST, password: "p" })).toBeUndefined();
});
