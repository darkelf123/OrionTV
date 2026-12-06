import { resolveResumeEpisodeIndex } from "@/utils/resumeEpisode";

describe("resolveResumeEpisodeIndex", () => {
  it("starts at episode 1 when there is no record and no explicit index", () => {
    expect(
      resolveResumeEpisodeIndex({ episodeIndex: 0, recordIndex: null, totalEpisodes: 12 })
    ).toBe(0);
  });

  it("resumes from the recorded episode (record is 1-based)", () => {
    expect(
      resolveResumeEpisodeIndex({ episodeIndex: 0, recordIndex: 5, totalEpisodes: 12 })
    ).toBe(4);
  });

  it("prefers an explicit episodeIndex over the record", () => {
    // 从「最近播放」点进来时会显式传集数，应以此为准
    expect(
      resolveResumeEpisodeIndex({ episodeIndex: 7, recordIndex: 2, totalEpisodes: 12 })
    ).toBe(7);
  });

  it("falls back to the record when explicit index is 0 (treated as unset)", () => {
    expect(
      resolveResumeEpisodeIndex({ episodeIndex: 0, recordIndex: 3, totalEpisodes: 12 })
    ).toBe(2);
  });

  it("clamps the record index when it exceeds the episode count", () => {
    // 记录说第 20 集，但只有 12 集 → 夹到最后一集
    expect(
      resolveResumeEpisodeIndex({ episodeIndex: 0, recordIndex: 20, totalEpisodes: 12 })
    ).toBe(11);
  });

  it("clamps an explicit index that exceeds the episode count", () => {
    expect(
      resolveResumeEpisodeIndex({ episodeIndex: 99, recordIndex: null, totalEpisodes: 12 })
    ).toBe(11);
  });

  it("handles a single-episode show", () => {
    expect(
      resolveResumeEpisodeIndex({ episodeIndex: 0, recordIndex: 1, totalEpisodes: 1 })
    ).toBe(0);
  });

  it("handles zero episodes without going negative", () => {
    expect(
      resolveResumeEpisodeIndex({ episodeIndex: 0, recordIndex: 3, totalEpisodes: 0 })
    ).toBe(0);
  });

  it("ignores an invalid record index", () => {
    expect(
      resolveResumeEpisodeIndex({ episodeIndex: 0, recordIndex: 0, totalEpisodes: 12 })
    ).toBe(0);
    expect(
      resolveResumeEpisodeIndex({ episodeIndex: 0, recordIndex: -3, totalEpisodes: 12 })
    ).toBe(0);
  });
});
