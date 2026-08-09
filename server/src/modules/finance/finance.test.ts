import { describe, expect, it } from "vitest";
import { derivePaymentStatus } from "./finance.service.js";

describe("derivePaymentStatus", () => {
  it("is UNPAID when nothing is paid", () => {
    expect(derivePaymentStatus(1000, 0, false)).toBe("UNPAID");
  });

  it("is PARTIAL between zero and total", () => {
    expect(derivePaymentStatus(1000, 400, false)).toBe("PARTIAL");
  });

  it("is PAID when paid equals total", () => {
    expect(derivePaymentStatus(1000, 1000, false)).toBe("PAID");
  });

  it("is PAID when overpaid", () => {
    expect(derivePaymentStatus(1000, 1200, false)).toBe("PAID");
  });

  it("is REFUNDED when nothing paid but a refund exists", () => {
    expect(derivePaymentStatus(1000, 0, true)).toBe("REFUNDED");
  });
});
