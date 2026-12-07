import Logger from '@/utils/Logger';

const logger = Logger.withTag('M3U');

// 单次拉取清单的硬超时：TV 上网络异常时 fetch 可能长时间挂住，
// 没有超时用户只会看到一直转圈，看不出是失败。
const M3U_TIMEOUT = 15000;

export interface Channel {
  id: string;
  name: string;
  url: string;
  logo: string;
  group: string;
}

export const parseM3U = (m3uText: string): Channel[] => {
  const parsedChannels: Channel[] = [];
  const lines = m3uText.split('\n');
  let currentChannelInfo: Partial<Channel> | null = null;

  for (const line of lines) {
    const trimmedLine = line.trim();
    if (trimmedLine.startsWith('#EXTINF:')) {
      currentChannelInfo = {}; // Start a new channel
      const commaIndex = trimmedLine.lastIndexOf(',');
      if (commaIndex !== -1) {
        currentChannelInfo.name = trimmedLine.substring(commaIndex + 1).trim();
        const attributesPart = trimmedLine.substring(8, commaIndex);
        const logoMatch = attributesPart.match(/tvg-logo="([^"]*)"/i);
        if (logoMatch && logoMatch[1]) {
          currentChannelInfo.logo = logoMatch[1];
        }
        const groupMatch = attributesPart.match(/group-title="([^"]*)"/i);
        if (groupMatch && groupMatch[1]) {
          currentChannelInfo.group = groupMatch[1];
        }
      } else {
        currentChannelInfo.name = trimmedLine.substring(8).trim();
      }
    } else if (currentChannelInfo && trimmedLine && !trimmedLine.startsWith('#') && trimmedLine.includes('://')) {
      currentChannelInfo.url = trimmedLine;
      currentChannelInfo.id = currentChannelInfo.url; // Use URL as ID
      
      // Ensure all required fields are present, providing defaults if necessary
      const finalChannel: Channel = {
        id: currentChannelInfo.id,
        url: currentChannelInfo.url,
        name: currentChannelInfo.name || 'Unknown',
        logo: currentChannelInfo.logo || '',
        group: currentChannelInfo.group || 'Default',
      };
      
      parsedChannels.push(finalChannel);
      currentChannelInfo = null; // Reset for the next channel
    }
  }
  return parsedChannels;
};

/**
 * 规范化直播源地址：
 * - 去掉首尾空白，以及误粘进来的引号 / 尖括号
 * - 没写协议时补 http://（局域网源基本都是 http；而且设置页保存 m3uUrl 时
 *   不做任何规范化，遥控器上最容易漏掉 "http://"）
 *
 * 注意：规范化放在「取流时」而不是「保存时」，这样用户之前已经存错的地址
 * 也能直接被救回来，不必重新输入。
 *
 * 例："192.168.9.23:8091/" → "http://192.168.9.23:8091/"
 */
export const normalizeM3uUrl = (raw: string): string => {
  let url = (raw || '').trim().replace(/^["'<]+|["'>]+$/g, '').trim();
  if (!url) {
    return '';
  }
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(url)) {
    url = `http://${url.replace(/^\/+/, '')}`;
  }
  return url;
};

export const fetchAndParseM3u = async (m3uUrl: string): Promise<Channel[]> => {
  const url = normalizeM3uUrl(m3uUrl);
  if (!url) {
    throw new Error('还没有填写直播源地址');
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), M3U_TIMEOUT);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) {
      throw new Error(`请求失败 HTTP ${response.status} ${response.statusText}`.trim());
    }
    const m3uText = await response.text();
    const channels = parseM3U(m3uText);
    if (channels.length === 0) {
      throw new Error('地址能访问，但内容不是有效的 M3U 列表（解析出 0 个频道）');
    }
    return channels;
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    logger.info("Error fetching or parsing M3U:", error);
    // 不再静默返回空数组：调用方必须知道失败原因才能在电视上提示用户
    throw new Error(`${reason}（地址：${url}）`);
  } finally {
    clearTimeout(timer);
  }
};

export const getPlayableUrl = (originalUrl: string | null): string | null => {
  if (!originalUrl) {
    return null;
  }
  // In React Native, we use the proxy for all http streams to avoid potential issues.
  // if (originalUrl.toLowerCase().startsWith('http://')) {
  //   // Use the baseURL from the existing api instance.
  //   if (!api.baseURL) {
  //       console.warn("API base URL is not set. Cannot create proxy URL.")
  //       return originalUrl; // Fallback to original URL
  //   }
  //   return `${api.baseURL}/proxy?url=${encodeURIComponent(originalUrl)}`;
  // }
  // HTTPS streams can be played directly.
  return originalUrl;
};
