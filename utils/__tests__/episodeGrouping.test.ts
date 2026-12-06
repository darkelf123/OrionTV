import { getEpisodeGroupCount, getEpisodeGroupIndex, EPISODE_GROUP_SIZE } from "@/utils/episodeGrouping";

describe("getEpisodeGroupCount", () => {
  it("returns 1 page for a single-episode show", () => {
    expect(getEpisodeGroupCount(1)).toBe(1);
  });

  it("returns 1 page for exactly one full page", () => {
    expect(getEpisodeGroupCount(EPISODE_GROUP_SIZE)).toBe(1);
  });

  it("returns 2 pages when one episode overflows", () => {
    expect(getEpisodeGroupCount(EPISODE_GROUP_SIZE + 1)).toBe(2);
  });

  it("never returns 0 for an empty show", () => {
    // 空剧集时 UI 仍需 1 页来显示占位提示
    expect(getEpisodeGroupCount(0)).toBe(1);
  });

  it("handles invalid input", () => {
    expect(getEpisodeGroupCount(NaN)).toBe(1);
    expect(getEpisodeGroupCount(-5)).toBe(1);
  });
});

describe("getEpisodeGroupIndex", () => {
  it("places episode 0 in group 0", () => {
    expect(getEpisodeGroupIndex(0, 40)).toBe(0);
  });

  it("places the last episode of page 1 in group 0", () => {
    expect(getEpisodeGroupIndex(EPISODE_GROUP_SIZE - 1, 40)).toBe(0);
  });

  it("places the first episode of page 2 in group 1", () => {
    expect(getEpisodeGroupIndex(EPISODE_GROUP_SIZE, 40)).toBe(1);
  });

  // 这条就是那个 bug 的直接回归测试
  it("treats the initial -1 index as group 0 instead of -1", () => {
    // 旧实现 Math.floor(-1 / 30) = -1 → episodes.slice(-30, 0) = [] → 空白
    expect(getEpisodeGroupIndex(-1, 40)).toBe(0);
    expect(getEpisodeGroupIndex(-1, 40)).not.toBe(-1);
  });

  it("clamps an index beyond the episode count to the last page", () => {
    expect(getEpisodeGroupIndex(999, 40)).toBe(1);
  });

  it("returns 0 when there are no episodes", () => {
    expect(getEpisodeGroupIndex(0, 0)).toBe(0);
    expect(getEpisodeGroupIndex(-1, 0)).toBe(0);
  });

  it("handles NaN safely", () => {
    expect(getEpisodeGroupIndex(NaN, 40)).toBe(0);
  });

  it("works with a custom group size", () => {
    expect(getEpisodeGroupIndex(10, 100, 10)).toBe(1);
    expect(getEpisodeGroupIndex(9, 100, 10)).toBe(0);
  });
});

describe("the empty-slice bug that caused the blank episode menu", () => {
  it("never produces an empty visible range for a valid group", () => {
    const total = 40;
    const groupCount = getEpisodeGroupCount(total);
    for (let epIndex = -1; epIndex < total; epIndex++) {
      const group = getEpisodeGroupIndex(epIndex, total);
      const start = group * EPISODE_GROUP_SIZE;
      const end = (group + 1) * EPISODE_GROUP_SIZE;
      const visible = Array.from({ length: total }, (_, i) => i).slice(start, end);
      expect(visible.length).toBeGreaterThan(0);
      expect(group).toBeGreaterThanOrEqual(0);
      expect(group).toBeLessThan(groupCount);
    }
  });
});
