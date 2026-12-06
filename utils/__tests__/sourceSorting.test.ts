import {
  sortSourcesByQuality,
  resolutionPriority,
  SortableSource,
} from "@/utils/sourceSorting";

const make = (over: Partial<SortableSource> & { source: string }): SortableSource => ({
  resolution: null,
  loadSpeed: null,
  speedBytesPerSecond: 0,
  pingTime: 0,
  ...over,
});

describe("resolutionPriority", () => {
  it("ranks by height from 4K down to 360p", () => {
    expect(resolutionPriority("2160p")).toBeGreaterThan(resolutionPriority("1080p"));
    expect(resolutionPriority("1080p")).toBeGreaterThan(resolutionPriority("720p"));
    expect(resolutionPriority("720p")).toBeGreaterThan(resolutionPriority("480p"));
    expect(resolutionPriority("480p")).toBeGreaterThan(resolutionPriority("360p"));
  });

  it("treats unknown resolution as lowest", () => {
    expect(resolutionPriority(null)).toBeLessThan(resolutionPriority("360p"));
    expect(resolutionPriority("")).toBeLessThan(resolutionPriority("360p"));
  });
});

describe("sortSourcesByQuality", () => {
  it("puts the faster source first", () => {
    const slow = make({ source: "slow", speedBytesPerSecond: 500 * 1024 });
    const fast = make({ source: "fast", speedBytesPerSecond: 5 * 1024 * 1024 });
    const sorted = sortSourcesByQuality([slow, fast]);
    expect(sorted[0].source).toBe("fast");
  });

  it("does not mutate the input array", () => {
    const input = [
      make({ source: "a", speedBytesPerSecond: 100 }),
      make({ source: "b", speedBytesPerSecond: 200 }),
    ];
    const copy = [...input];
    sortSourcesByQuality(input);
    expect(input).toEqual(copy);
  });

  it("falls back to resolution when speeds are close (within 20%)", () => {
    const hd = make({
      source: "hd",
      resolution: "1080p",
      speedBytesPerSecond: 1000 * 1024,
    });
    const sd = make({
      source: "sd",
      resolution: "480p",
      speedBytesPerSecond: 900 * 1024,
    });
    const sorted = sortSourcesByQuality([sd, hd]);
    // 速度差 10% < 20% 阈值 → 按清晰度决定，1080p 胜出
    expect(sorted[0].source).toBe("hd");
  });

  it("prefers speed over resolution when speed differs clearly", () => {
    const hdButSlow = make({
      source: "hd-slow",
      resolution: "1080p",
      speedBytesPerSecond: 100 * 1024,
    });
    const sdButFast = make({
      source: "sd-fast",
      resolution: "480p",
      speedBytesPerSecond: 8 * 1024 * 1024,
    });
    const sorted = sortSourcesByQuality([hdButSlow, sdButFast]);
    expect(sorted[0].source).toBe("sd-fast");
  });

  it("prefers sources that have speed data over those without", () => {
    const withSpeed = make({ source: "with", speedBytesPerSecond: 1024 });
    const withoutSpeed = make({ source: "without", speedBytesPerSecond: 0 });
    const sorted = sortSourcesByQuality([withoutSpeed, withSpeed]);
    expect(sorted[0].source).toBe("with");
  });

  it("uses ping time as the last tiebreaker", () => {
    const slowPing = make({
      source: "slow-ping",
      resolution: "720p",
      speedBytesPerSecond: 1000,
      pingTime: 300,
    });
    const fastPing = make({
      source: "fast-ping",
      resolution: "720p",
      speedBytesPerSecond: 1000,
      pingTime: 30,
    });
    const sorted = sortSourcesByQuality([slowPing, fastPing]);
    expect(sorted[0].source).toBe("fast-ping");
  });

  it("handles an empty list", () => {
    expect(sortSourcesByQuality([])).toEqual([]);
  });
});
