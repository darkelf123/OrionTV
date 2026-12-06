/**
 * 播放源排序规则。
 *
 * 与网页端 preferBestSource 的排序口径保持一致：
 *   速度优先 → 清晰度 → 延迟
 * 让电视端和网页端挑到同一个源。
 */

/** 参与排序的播放源最小结构（避免依赖具体 store 类型，方便单测） */
export interface SortableSource {
  source: string;
  resolution?: string | null;
  loadSpeed?: string | null;
  speedBytesPerSecond?: number;
  pingTime?: number;
}

/**
 * 清晰度优先级：4K > 2K > 1080p > 720p > 480p > 360p > 未知
 */
export const resolutionPriority = (res?: string | null): number => {
  const value = res || "";
  if (value.includes("2160") || value.includes("4K")) return 5;
  if (value.includes("1440") || value.includes("2K")) return 4;
  if (value.includes("1080")) return 3;
  if (value.includes("720")) return 2;
  if (value.includes("480")) return 1;
  if (value.includes("360")) return 0;
  return -1;
};

/**
 * 速度差异小于 20% 视为「差不多」，此时不按速度排序，
 * 避免测速噪声把真正更清晰的源挤下去。
 */
const SPEED_DIFF_THRESHOLD = 0.2;

/**
 * 按「速度 → 清晰度 → 延迟」对播放源排序，返回新数组（不改原数组）。
 */
export const sortSourcesByQuality = <T extends SortableSource>(
  sources: T[]
): T[] => {
  return [...sources].sort((a, b) => {
    // 1) 速度优先
    const aSpeed = a.speedBytesPerSecond ?? 0;
    const bSpeed = b.speedBytesPerSecond ?? 0;
    if (aSpeed && bSpeed) {
      const diff = aSpeed - bSpeed;
      const threshold = Math.max(aSpeed, bSpeed) * SPEED_DIFF_THRESHOLD;
      if (Math.abs(diff) > threshold) {
        return bSpeed - aSpeed;
      }
    } else if (aSpeed !== bSpeed) {
      // 一方有速度数据、一方没有：有数据的优先
      return bSpeed - aSpeed;
    }

    // 2) 速度接近时比清晰度
    const resolutionDiff =
      resolutionPriority(b.resolution) - resolutionPriority(a.resolution);
    if (resolutionDiff !== 0) return resolutionDiff;

    // 3) 最后比延迟（越小越好）
    return (a.pingTime ?? 0) - (b.pingTime ?? 0);
  });
};
