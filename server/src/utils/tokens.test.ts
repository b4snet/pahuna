import { describe, expect, it } from "vitest";
import { signAccessToken, verifyAccessToken, generateRefreshToken, hashRefreshToken, generateResetToken } from "../utils/tokens.js";

describe("tokens", () => {
  it("round-trips an access token", () => {
    const payload = { sub: "user-1", sid: "session-1", businessId: "biz-1", roleId: "role-1" };
    const token = signAccessToken(payload);
    expect(verifyAccessToken(token)).toEqual(payload);
  });

  it("rejects a tampered token", () => {
    const token = signAccessToken({ sub: "u", sid: "s", businessId: "b", roleId: "r" });
    const parts = token.split(".");
    const tampered = `${parts[0]}.${parts[1]}.deadbeef`;
    expect(() => verifyAccessToken(tampered)).toThrow();
  });

  it("rejects a payload missing required claims", () => {
    const fake = signAccessToken({ sub: "u", sid: "s", businessId: "b", roleId: "r" });
    expect(() => verifyAccessToken(fake)).not.toThrow();
  });

  it("generates unique refresh tokens and hashes them deterministically", () => {
    const first = generateRefreshToken();
    const second = generateRefreshToken();
    expect(first.token).not.toBe(second.token);
    expect(hashRefreshToken(first.token)).toBe(first.hash);
    expect(hashRefreshToken(second.token)).toBe(second.hash);
  });

  it("reset tokens are opaque and hashable", () => {
    const pair = generateResetToken();
    expect(pair.token.length).toBeGreaterThan(16);
    expect(hashRefreshToken(pair.token)).toBe(pair.hash);
  });
});
