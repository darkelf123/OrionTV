import Logger from '@/utils/Logger';

const logger = Logger.withTag('M3U8');

export interface VideoQualityInfo {
  /** 清晰度，如 720p / 1080p；无法判断时为 null */
  resolution: string | null;
  /** 实测下载速度，如 2.3MB/s；测速失败时为 null */
  loadSpeed: string | null;
  /** 实测速度（字节/秒），用于排序；测速失败时为 0 */
  speedBytesPerSecond: number;
  /** 网络延迟（毫秒） */
  pingTime: number;
}

interface CacheEntry {
  resolution: string | null;
  loadSpeed: string | null;
  speedBytesPerSecond: number;
  pingTime: number;
  timestamp: number;
}

const resolutionCache: { [url: string]: CacheEntry } = {};
const CACHE_DURATION = 5 * 60 * 1000; // 5 minutes

/** 单源测速总超时（毫秒）。与网页端 4s 硬超时保持一致。 */
const SPEED_TEST_TIMEOUT_MS = 4000;
/** 测速时读取的最大字节数，避免为了测速把整段视频拉下来。 */
const SPEED_TEST_MAX_BYTES = 512 * 1024;

/**
 * 把字节/秒格式化成人类可读的速度字符串。
 */
export const formatLoadSpeed = (bytesPerSecond: number): string => {
  if (!bytesPerSecond || bytesPerSecond <= 0) return '未知';
  const kb = bytesPerSecond / 1024;
  if (kb >= 1024) {
    return `${(kb / 1024).toFixed(1)}MB/s`;
  }
  return `${kb.toFixed(0)}KB/s`;
};

/**
 * 测量请求延迟（毫秒）。用 HEAD 请求，尽量少传数据。
 */
const measurePing = async (url: string, signal?: AbortSignal): Promise<number> => {
  const start = Date.now();
  try {
    await fetch(url, { method: 'HEAD', signal });
  } catch {
    // HEAD 可能被服务端拒绝（CORS / 405），失败也要记录耗时
  }
  return Date.now() - start;
};

/**
 * 测量下载速度。读取一小段数据后按实际耗时计算带宽。
 */
const measureSpeed = async (
  url: string,
  signal?: AbortSignal
): Promise<{ bytesPerSecond: number; bytesRead: number }> => {
  const start = Date.now();
  const response = await fetch(url, { signal });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }

  const reader = response.body?.getReader();
  if (!reader) {
    // 没有流式 body（老环境 / polyfill），退化为读取整个 body
    const buffer = await response.arrayBuffer();
    const elapsed = Math.max(Date.now() - start, 1);
    return {
      bytesPerSecond: (buffer.byteLength / elapsed) * 1000,
      bytesRead: buffer.byteLength,
    };
  }

  let bytesRead = 0;
  try {
    while (bytesRead < SPEED_TEST_MAX_BYTES) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) bytesRead += value.byteLength;
    }
  } finally {
    // 主动断开，避免继续下载剩余内容
    try {
      await reader.cancel();
    } catch {
      // ignore
    }
  }

  const elapsed = Math.max(Date.now() - start, 1);
  return { bytesPerSecond: (bytesRead / elapsed) * 1000, bytesRead };
};

/**
 * 从 m3u8 地址获取清晰度与网络速度信息。
 *
 * 与网页端 getVideoResolutionFromM3u8 行为对齐：
 * - 清晰度：解析 m3u8 播放列表里的 RESOLUTION 字段
 * - 速度：实际下载一段数据测带宽
 * - 延迟：HEAD 请求耗时
 *
 * 与网页端的差异：网页端用 hls.js + video 元素测速（浏览器专属），
 * React Native 端改用 fetch 读取数据流计速，等效且不需要额外的播放器依赖。
 */
export const getVideoQualityInfo = async (
  url: string,
  signal?: AbortSignal
): Promise<VideoQualityInfo> => {
  const empty: VideoQualityInfo = {
    resolution: null,
    loadSpeed: null,
    speedBytesPerSecond: 0,
    pingTime: 0,
  };

  if (!url) return empty;

  // 1. 缓存优先
  const cachedEntry = resolutionCache[url];
  if (cachedEntry && Date.now() - cachedEntry.timestamp < CACHE_DURATION) {
    logger.info(
      `[PERF] M3U8 quality detection CACHED - ${cachedEntry.resolution} / ${cachedEntry.loadSpeed}`
    );
    return {
      resolution: cachedEntry.resolution,
      loadSpeed: cachedEntry.loadSpeed,
      speedBytesPerSecond: cachedEntry.speedBytesPerSecond,
      pingTime: cachedEntry.pingTime,
    };
  }

  const isM3U8 = url.toLowerCase().includes('.m3u8');

  // 总超时保护：慢源不能无限期挂住整轮测速
  const timeoutController = new AbortController();
  const timeout = setTimeout(
    () => timeoutController.abort(),
    SPEED_TEST_TIMEOUT_MS
  );
  const abortListener = () => timeoutController.abort();
  signal?.addEventListener('abort', abortListener);

  try {
    // 清晰度：只有 m3u8 才有播放列表可解析
    let resolution: string | null = null;
    if (isM3U8) {
      try {
        const response = await fetch(url, { signal: timeoutController.signal });
        if (response.ok) {
          const playlist = await response.text();
          const lines = playlist.split('\n');
          let highestResolution = 0;
          for (const line of lines) {
            if (line.startsWith('#EXT-X-STREAM-INF')) {
              const resolutionMatch = line.match(/RESOLUTION=(\d+)x(\d+)/);
              if (resolutionMatch) {
                const height = parseInt(resolutionMatch[2], 10);
                if (height > highestResolution) {
                  highestResolution = height;
                  resolution = `${height}p`;
                }
              }
            }
          }
        }
      } catch (error) {
        if ((error as Error).name !== 'AbortError') {
          logger.info(`Failed to parse resolution for ${url}`, error);
        }
      }
    }

    // 速度 + 延迟：并发测，两者互不依赖
    const [speedResult, pingTime] = await Promise.all([
      measureSpeed(url, timeoutController.signal).catch((error) => {
        if ((error as Error).name !== 'AbortError') {
          logger.info(`Failed to measure speed for ${url}`, error);
        }
        return null;
      }),
      measurePing(url, timeoutController.signal).catch(() => 0),
    ]);

    const speedBytesPerSecond = speedResult?.bytesPerSecond ?? 0;
    const loadSpeed = speedResult ? formatLoadSpeed(speedResult.bytesPerSecond) : null;

    const info: VideoQualityInfo = {
      resolution,
      loadSpeed,
      speedBytesPerSecond,
      pingTime,
    };

    resolutionCache[url] = {
      ...info,
      timestamp: Date.now(),
    };

    logger.info(
      `[PERF] M3U8 quality detection COMPLETE - ${resolution} / ${loadSpeed} / ping ${pingTime}ms`
    );
    return info;
  } catch (error) {
    logger.info(`[PERF] M3U8 quality detection ERROR - ${error}`);
    return empty;
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener('abort', abortListener);
  }
};

/**
 * 保留旧接口：只取清晰度。
 * @deprecated 改用 getVideoQualityInfo，同时拿到速度信息。
 */
export const getResolutionFromM3U8 = async (
  url: string,
  signal?: AbortSignal
): Promise<string | null> => {
  const info = await getVideoQualityInfo(url, signal);
  return info.resolution;
};
