# Fork 改动说明

本文记录这个 fork 相对上游 `v1.3.14` 的全部改动：做了什么、为什么做、
怎么实现的，以及踩过的坑。

**基线**：`orion-lib/OrionTV` @ `v1.3.14`
**当前版本**：`v1.4.5`
**改动规模**：25 个文件，+1277 / -215

---

## 目录

1. [源测速与排序](#1-源测速与排序)
2. [点海报直接开播](#2-点海报直接开播)
3. [播放记录与续播](#3-播放记录与续播)
4. [切源入口可达性](#4-切源入口可达性)
5. [只提示不自动切](#5-只提示不自动切)
6. [选集菜单空白修复](#6-选集菜单空白修复)
7. [退出登录与重登熔断](#7-退出登录与重登熔断)
8. [豆瓣推荐直接播放](#8-豆瓣推荐直接播放)
9. [失败兜底](#9-失败兜底)

---

## 1. 源测速与排序

### 问题

上游只按分辨率标签排序源：

```ts
// stores/detailStore.ts（原）
// 优先级: 1080p > 720p > 480p > 360p > 无
```

但实际播放体验的决定因素是**带宽**。一个标着 1080p 的源如果只有 300KB/s，
播放体验远不如一个 720p 但有 3MB/s 的源。分辨率标签经常与实际不符。

### 实现

**`services/m3u8.ts` — 新增 `getVideoQualityInfo()`**

用 `fetch` 读流采样下载速度，而不是解析 m3u8 里的标签：

- 单源最多采样 512KB
- 单源硬超时 4s
- 返回 `{ resolution, speedBytesPerSecond, loadSpeed }`

选择 `fetch` 而不是引入 hls.js：React Native 环境下 hls.js 依赖完整浏览器
API，而带宽采样只需要一个可读流，代价小得多。

**`utils/sourceSorting.ts` — 抽出共享排序规则**

```ts
// 1) 速度优先
if (speedDiff > max(speedA, speedB) * 0.2) return speedB - speedA;
// 2) 速度接近时比清晰度
// 3) 最后比延迟
```

**"速度差 < 20% 才比清晰度"** 是关键：两个源速度接近时选清晰的，
差距明显时选快的 —— 这样不会出现"清晰度更高但慢 10 倍"的倒挂。

详情页和播放中的源选择器**共用这一份规则**（`sortSourcesByQuality`），
不会出现两处排序不一致。

### 效果

详情页每个源显示绿色速度徽标，按速度从快到慢排列。

---

## 2. 点海报直接开播

### 问题

上游的卡片点击流程是：

```
海报 → 详情页 → 手动选源 → 点集数 → 播放
```

对于只想"看这个片"的用户，多了两步无谓操作。

### 实现

`components/VideoCard.{tv,mobile,tablet}.tsx` 三端统一改为直接进 `/play`：

```ts
router.push({ pathname: "/play", params: { source, id, title } });
```

`stores/playerStore.ts` 的 `loadVideo` 负责后续解析：

- 有明确源 → 按 `source + id` 精确加载
- 加载全部候选源并测速 → 选最快的
- 查播放记录 → 决定播第几集、从哪个进度点开始

### 例外：豆瓣条目

豆瓣目录里的条目 `id` 其实是**标题字符串**，`source` 是 `"douban"`，不是真实
的源和剧集 id。直接播必然失败。

所以 `loadVideo` 里识别这种情况：

```ts
const isDouban = source === "douban";
const effectiveSource = isDouban ? undefined : source;
const effectiveId = isDouban ? undefined : id;
```

不指定偏好源 → 走全源搜索路径。

---

## 3. 播放记录与续播

### 问题 A：「最近播放」永远不刷新

```ts
// stores/homeStore.ts loadMoreData（原）
if (loadingMore || !hasMore) return;
```

「最近播放」是一次性全量数据，首次加载后 `hasMore` 恒为 `false`，
于是**此后每次刷新都被这个守卫拦下**，列表永远停留在旧数据。

**修复**：对最近播放这一分类放开 `!hasMore` 限制（它不走分页）。

### 问题 B：播放记录写不进去

```ts
// stores/playerStore.ts _savePlayRecord（原）
if (!immediate) {
  if (get()._isRecordSaveThrottled) return;
  set({ _isRecordSaveThrottled: true });   // ← 先置位
  ...
}
if (detail && status?.isLoaded) {           // ← 后判断能否保存
  PlayRecordManager.save(...)
}
```

第一次状态更新时 `durationMillis` 通常还没就绪 → 保存被跳过，
**但节流标记已经是 `true`** → 接下来 10 秒内所有更新全被丢弃。

短时间观看的剧集，记录根本没落库。

**修复**：

- 先校验能否保存，通过了才置位节流标记
- 保存失败时释放节流，允许重试
- 播放页卸载时强制保存一次（`immediate: true`）—— 看半集就退出也能存住

### 问题 C：不知道该播哪一集

**`utils/resumeEpisode.ts` — 新增 `resolveResumeEpisodeIndex()`**

```
显式 episodeIndex（从「最近播放」进入，> 0）→ 用它
否则 播放记录里的 index（1-based）        → index - 1
否则                                       → 第 1 集
结果统一夹在 [0, 总集数-1] 内
```

配合 `loadVideo` 里已有的 `initialPosition` 实现「接着上次看」。

---

## 4. 切源入口可达性

### 问题

上游控制栏有 7 个按钮，切换源在**最右边第 7 个**，图标还是个 `Tv`（电视）。
TV 端焦点默认在播放/暂停（第 2 个），要按 **5 次右键**才聚焦得到。

同时 `hooks/useTVRemoteHandler.ts` 里：

```ts
if (showControls) {
  return;   // 控制栏显示时所有按键被吞
}
```

没有任何快捷键。结论是：入口存在，但实际不可达。

### 实现

1. **切源按钮移到控制栏第一位**，图标换成 `ArrowLeftRight`（双向箭头），
   带角标显示可选源数量 → 焦点在播放/暂停，按一次「左」就到
2. **遥控器「菜单键」直达**源选择弹窗：

   ```ts
   if (event.eventType === "menu") {
     setShowSourceModal(true);
     return;
   }
   ```

   放在 `if (showControls) return` **之前**，任何状态都可用
3. **源选择弹窗重做**：按测速速度排序，每项显示 `源名` + `1080p · 2.3MB/s`，
   当前源标注「（当前）」

---

## 5. 只提示不自动切

### 权衡

最初实现的是「后台测速后自动切到最快源」。实际用起来不好：

切源必然要重新缓冲、播放会顿一下。用户已经看了几分钟时被打断，
比省那几百毫秒更烦。

因此改为**只提示，不自动切** —— 与网页端行为一致，由用户自己决定。

### 实现

- `detailStore.init` 的选项 `autoSelectFastest` → `notifyFasterSource`
- 测速排序**保留**（源列表仍按速度排，用户手动选时看得到快慢）
- 删除 `playerStore.switchToFastestSource`
- 顺带解除 `detailStore ↔ playerStore` 的循环依赖

> 自动换源仍然保留在「当前源播放失败」时 —— 那是兜底路径，不属于打断。

---

## 6. 选集菜单空白修复

### 问题

播放中打开「选择剧集」，菜单一片空白，无法切换集数。

### 根因

```tsx
// components/EpisodeSelectionModal.tsx（原）
const [selectedEpisodeGroup, setSelectedEpisodeGroup] =
  useState(Math.floor(currentEpisodeIndex / 30));
```

失败链条：

1. `playerStore` 里 `currentEpisodeIndex` **初始值是 -1**
2. 该弹窗**无条件挂载**在播放页里，页面一渲染就挂载，此时异步加载还没完成
3. `Math.floor(-1 / 30)` = **-1**
4. FlatList 数据 = `episodes.slice(-30, 0)` = **空数组**
5. `useState` 初始值**不会**随后续状态自动更新 → 菜单永远空白

### 为什么上游不太触发

原来点海报先经详情页，详情页做过初始化，`currentEpisodeIndex` 往往已有缓存值。
改成「点海报直接进播放页」后，组件必然在加载完成前挂载，
**从偶发变成必现**。

> 教训：缩短加载路径会暴露所有依赖异步状态的 `useState` 初始值。

### 修复

**`utils/episodeGrouping.ts` — 新增**，把边界统一收口：

- `getEpisodeGroupCount(total)` —— 至少 1 页，空/NaN/负数都返回 1
- `getEpisodeGroupIndex(index, total)` —— `-1` 当 0 处理，结果夹在 `[0, groupCount-1]`

弹窗改为 `useEffect` 跟随当前集数更新分组；每次打开弹窗回到当前播放集所在分组；
空数据时给出「暂无剧集信息，请稍后重试」而不是留白。

---

## 7. 退出登录与重登熔断

### 问题

- 设置页**没有**退出账号入口（退出只在首页图标里）
- 退出失败时本地状态不变 → 用户卡在"提示不能登录 → 退不掉 → 再登录还是失败"的循环
- `services/api.ts` 遇 401 会自动恢复会话并重试，恢复失败后打开登录框；
  如果凭据一直不对，就会**无限自动恢复 + 反复弹登录框**

### 实现

**`components/settings/AccountSection.tsx` — 新增**

账号区块，显示当前登录状态 + 退出按钮。

UI 严格遵循项目既有规范：`SettingsSection` 容器
（`borderWidth:1 / borderColor:#333 / borderRadius:12`）、
标题 `16px bold` + 副标题 `12px #888 italic`、
按钮用 `StyledButton` 的 `ghost` variant（项目里没有 danger/红色按钮）。

**`stores/authStore.ts` — 退出必须无条件成功**

```ts
logout: async () => {
  try { await api.logout(); } catch (e) { /* 忽略 */ }
  // 无论服务器调用是否成功，都清掉本地身份
  await LoginCredentialsManager.clear();
  // ... 清除 token / cookie / 登录状态
};
```

**`services/api.ts` — 重登熔断**

```ts
const MAX_SESSION_RESTORE_ATTEMPTS = 3;
```

连续失败达到阈值后停止自动恢复，交给用户手动登录。

---

## 8. 豆瓣推荐直接播放

### 问题

首页豆瓣推荐点了不播，要手动选源选集 —— 与搜索结果的交互不一致。

### 实现

豆瓣条目现在与搜索结果走**完全同一条路径**：

```
点击 → /play → 识别 source === "douban" → 搜全部源 → 测速 → 选最快 → 开播
```

`detailStore.init` 新增 `preferFastestOnLoad`：全源搜索完成后按测速结果选最快的。

> 这不违背「不自动切源」的取舍 —— 首次加载时还没开始播，选谁都不打断用户。

### 代价

豆瓣不知道目标源属于哪个站，必须搜全部源（约 10–20 秒，有加载动画），
比点搜索结果（2–3 秒）慢。换来的是不用手动选源选集。

---

## 9. 失败兜底

### 问题

```tsx
// app/play.tsx（原）
if (!detail) {
  return <VideoLoadingAnimation showProgressBar />;
}
```

豆瓣路径会搜全部源，若所有源都没有这个片子，`detail` 永远为 `null`
→ **无限转圈，没有返回入口，看起来像死机**。

### 实现

加载结束仍无结果时，显示「无法播放 + 原因 + 返回按钮」。

判断是安全的：`detailStore.init` 每次开始都重置 `error` / `loading`，
`finally` 中一定把 `loading` 置为 `false`，
所以「不 loading 且没有 detail」必然意味着失败，不会误伤正常加载。

---

## 测试

新增三个纯函数模块，全部带单元测试：

| 模块 | 测试文件 | 用例数 |
|---|---|---|
| `utils/sourceSorting.ts` | `utils/__tests__/sourceSorting.test.ts` | 9 |
| `utils/resumeEpisode.ts` | `utils/__tests__/resumeEpisode.test.ts` | 9 |
| `utils/episodeGrouping.ts` | `utils/__tests__/episodeGrouping.test.ts` | 14 |
| `services/m3u8.ts` | `services/__tests__/m3u8.test.ts` | 3 |

其中包含针对上述每个 bug 的**直接回归用例**，例如：

```ts
it("treats the initial -1 index as group 0 instead of -1", () => {
  expect(getEpisodeGroupIndex(-1, 40)).toBe(0);
});
```

### 验证基线

- `yarn typecheck` —— 与上游基线错误数一致（本 fork 的改动文件零错误）
- `yarn lint` —— 改动文件全部通过
- `yarn test-ci` —— 84/85 通过（唯一失败是上游遗留的 `ThemedText` snapshot）

---

## 提交历史

| 提交 | 内容 |
|---|---|
| `334dcad` | 选集空白 |
| `0a3f0c3` | 失败兜底 |
| `46de1b9` | 切源入口 + 豆瓣 |
| `a5ca8e1` | 改为只提示 |
| `78571fc` | 版本 |
| `7d733a5` | 记录/续播/直达播放 |
| `257bbd2` | 退出登录 + 重登熔断 |
| `7007f01` | 源测速与排序 |


---

## 附：配套的服务端

本客户端面向 **[MoonTV](https://github.com/stardm0/MoonTV)** 一类的影视聚合服务端。
我自己的服务端 fork：**[darkelf123/MoonTV](https://github.com/darkelf123/MoonTV)**

服务端侧做了搜索超时、配置缓存与渐进式播放的优化，改动说明见
[其 `docs/FORK_NOTES.md`](https://github.com/darkelf123/MoonTV/blob/main/fork-docs/FORK_NOTES.md)。

### 两边的分工

| | MoonTV（服务端 / 网页端） | OrionTV（本客户端） |
|---|---|---|
| 角色 | 服务端 + 网页端 | Android TV / Apple TV 客户端 |
| 源排序 | 网页端实测速度并排序 | 客户端实测速度并排序 |
| 排序口径 | `速度 → 清晰度 → 延迟` | **同一套** |
| 播放记录 | Redis 按用户名存储 | 读写同一套 `/api/playrecords`，多端同步 |
| 历史 / 收藏 | 按用户名隔离 | 与网页端一致 |

### 客户端实际使用的服务端端点

| 端点 | 用途 |
|---|---|
| `/api/search` | 搜索 |
| `/api/search/one` | 单源精确搜索 |
| `/api/search/resources` | 可用源列表 |
| `/api/detail` | 剧集详情 |
| `/api/douban` | 豆瓣分类 |
| `/api/playrecords` | 播放记录（多端同步） |
| `/api/searchhistory` | 搜索历史 |
| `/api/favorites` | 收藏 |
| `/api/login` | 登录 |
| `/api/server-config` | 服务端配置 |

以上都是标准端点，**不依赖**服务端 fork 新增的 `/api/play-target` ——
那个端点服务于网页端的渐进式播放，客户端侧用自己的测速与源选择实现。
