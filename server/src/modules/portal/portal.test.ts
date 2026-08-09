import { describe, expect, it } from "vitest";
import { generateToken, readPortalConfig } from "./portal.service.js";

describe("portal.service", () => {
  describe("generateToken", () => {
    it("produces unique opaque tokens", () => {
      const a = generateToken();
      const b = generateToken();
      expect(a).not.toBe(b);
      expect(a.length).toBeGreaterThan(20);
    });
  });

  describe("readPortalConfig", () => {
    it("defaults both flags off", () => {
      expect(readPortalConfig(undefined)).toEqual({ publicBookingEnabled: false, qrOrderingEnabled: false });
      expect(readPortalConfig(null)).toEqual({ publicBookingEnabled: false, qrOrderingEnabled: false });
      expect(readPortalConfig({})).toEqual({ publicBookingEnabled: false, qrOrderingEnabled: false });
    });

    it("reads flags from a portal block", () => {
      expect(readPortalConfig({ portal: { publicBookingEnabled: true, qrOrderingEnabled: false } })).toEqual({
        publicBookingEnabled: true,
        qrOrderingEnabled: false,
      });
    });

    it("ignores non-boolean values", () => {
      expect(readPortalConfig({ portal: { publicBookingEnabled: "yes" as never, qrOrderingEnabled: 1 as never } })).toEqual({
        publicBookingEnabled: false,
        qrOrderingEnabled: false,
      });
    });
  });
});
