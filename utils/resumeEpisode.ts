/**
 * 续播集数解析逻辑的单元测试。
 *
 * 规则（与 playerStore.loadVideo 保持一致）：
 * - 显式传了 episodeIndex 且 > 0 → 用它（从「最近播放」进）
 * - 否则有播放记录 → 按记录集数续播（记录是 1-based）
 * - 若记录集数超出总集数 → 夹到最后 1 集
 * - 都没有 → 第 1 集（index 0）
 */
export const resolveResumeEpisodeIndex = (params: {
  /** 调用方显式传入的集数索引（0-based）；未传 / 传 0 视为「没指定」 */
  episodeIndex?: number;
  /** 播放记录里的集数（1-based） */
  recordIndex?: number | null;
  /** 总集数 */
  totalEpisodes: number;
}): number => {
  const { episodeIndex, recordIndex, totalEpisodes } = params;
  const maxIndex = Math.max(totalEpisodes - 1, 0);

  const explicitlyAsked =
    typeof episodeIndex === "number" && Number.isFinite(episodeIndex) && episodeIndex > 0;

  if (explicitlyAsked) {
    return Math.min(episodeIndex as number, maxIndex);
  }

  if (typeof recordIndex === "number" && recordIndex > 0) {
    return Math.min(recordIndex - 1, maxIndex);
  }

  return 0;
};
