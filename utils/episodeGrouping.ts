/**
 * 选集分页（分组）计算。
 *
 * 抽成纯函数的原因：原实现把分组初始值直接写成
 *   `useState(Math.floor(currentEpisodeIndex / 30))`
 * 而 `currentEpisodeIndex` 的初始值是 -1，播放页一渲染组件就挂载了，
 * 于是 group = -1，`episodes.slice(-30, 0)` 返回空数组 → 选集菜单永远空白。
 *
 * 这里把所有边界（-1 / 越界 / 0 集）都收进一个函数，便于单测覆盖。
 */

export const EPISODE_GROUP_SIZE = 30;

/** 总页数（至少 1 页，便于 UI 判断要不要显示分组按钮） */
export const getEpisodeGroupCount = (
  totalEpisodes: number,
  groupSize: number = EPISODE_GROUP_SIZE
): number => {
  if (!Number.isFinite(totalEpisodes) || totalEpisodes <= 0) return 1;
  return Math.max(Math.ceil(totalEpisodes / groupSize), 1);
};

/**
 * 某集所在的分组下标（0-based），结果永远落在 [0, groupCount-1]。
 */
export const getEpisodeGroupIndex = (
  currentEpisodeIndex: number,
  totalEpisodes: number,
  groupSize: number = EPISODE_GROUP_SIZE
): number => {
  const groupCount = getEpisodeGroupCount(totalEpisodes, groupSize);
  // currentEpisodeIndex 初始是 -1，必须当下标 0 处理，否则会算出负数分组
  const safeIndex = Number.isFinite(currentEpisodeIndex)
    ? Math.max(currentEpisodeIndex, 0)
    : 0;
  const group = Math.floor(safeIndex / groupSize);
  return Math.min(Math.max(group, 0), groupCount - 1);
};
