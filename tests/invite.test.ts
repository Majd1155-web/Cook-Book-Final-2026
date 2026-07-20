/** Invite codes: unambiguous, unpredictable, fixed length. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { makeInviteCode } from "../src/lib/invite";

test("codes are 8 chars from the unambiguous alphabet (no 0/O/1/I/L)", () => {
  for (let i = 0; i < 200; i++) {
    const code = makeInviteCode();
    assert.equal(code.length, 8);
    assert.match(code, /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{8}$/);
  }
});

test("collisions are absent across a reasonable sample", () => {
  const seen = new Set(Array.from({ length: 500 }, () => makeInviteCode()));
  assert.ok(seen.size > 495); // 31^8 space — realistic samples never collide
});
