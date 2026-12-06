import { formatLoadSpeed } from "@/services/m3u8";

describe("formatLoadSpeed", () => {
  it("formats bytes per second into KB/s below 1MB/s", () => {
    expect(formatLoadSpeed(512 * 1024)).toBe("512KB/s");
    expect(formatLoadSpeed(100 * 1024)).toBe("100KB/s");
  });

  it("formats into MB/s at or above 1MB/s", () => {
    expect(formatLoadSpeed(1024 * 1024)).toBe("1.0MB/s");
    expect(formatLoadSpeed(2.5 * 1024 * 1024)).toBe("2.5MB/s");
  });

  it("returns 未知 for zero or invalid speed", () => {
    expect(formatLoadSpeed(0)).toBe("未知");
    expect(formatLoadSpeed(-1)).toBe("未知");
    expect(formatLoadSpeed(NaN)).toBe("未知");
  });
});
