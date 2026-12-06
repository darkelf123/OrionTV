# OrionTV — 个人定制版 📺

> [OrionTV](https://github.com/orion-lib/OrionTV) 的个人 fork。
> 上游是一个扎实的 TV 播放器；这个 fork 在此基础上修掉了几个实际使用中才会
> 暴露的问题，并补上了我自己在用时希望有的功能。

**上游**：`v1.3.14` · **本 fork**：`v1.4.5` · 改动规模：25 文件 +1277 / -215

📖 **详细改动说明** → [`docs/FORK_NOTES.md`](docs/FORK_NOTES.md)
📄 **上游原始 README** → [`docs/UPSTREAM_README.md`](docs/UPSTREAM_README.md)

---

## 配套的服务端

这个客户端面向 **[MoonTV](https://github.com/stardm0/MoonTV)** 一类的影视聚合
服务端 —— 我自己的 fork 在这里：**[darkelf123/MoonTV](https://github.com/darkelf123/MoonTV)**

> 服务端提供了搜索、详情、豆瓣分类、播放记录、收藏等标准 API，
> 本客户端直接对接这些端点；服务端的搜索超时与配置缓存优化同样作用于
> 电视端的搜索请求。

**两边的分工**：

| | MoonTV（服务端 / 网页端） | OrionTV（本客户端） |
|---|---|---|
| 角色 | 服务端 + 网页端 | Android TV / Apple TV 客户端 |
| 源排序 | 网页端实测速度并排序 | 客户端实测速度并排序 |
| 排序口径 | `速度 → 清晰度 → 延迟` | **同一套** |
| 播放记录 | Redis 按用户名存储 | 读写同一套 `/api/playrecords`，多端同步 |
| 历史 / 收藏 | 按用户名隔离 | 与网页端一致 |

服务端侧的改动说明见
[darkelf123/MoonTV 的 `docs/FORK_NOTES.md`](https://github.com/darkelf123/MoonTV/blob/main/fork-docs/FORK_NOTES.md)。

---

## 做了什么

一句话：**把"能播"变成"好用"** —— 播放源按真实速度排序、点海报直接开播、
自动续播、切源入口触手可及、选集不再空白。

### 特性一览

| # | 特性 | 说明 |
|---|---|---|
| 1 | **真实测速的源排序** | 实测每个源的下载速度，按「速度 → 清晰度 → 延迟」排序，不再只信分辨率标签 |
| 2 | **点海报直接开播** | 一键进入播放页，自动选源 + 自动续播，无需手动选源选集 |
| 3 | **播放记录续播** | 自动定位到上次那一集、那个进度点继续看 |
| 4 | **一键切源** | 控制栏首位 + 遥控器菜单键直达；源列表带实测速度标注 |
| 5 | **只提示不打断** | 发现更快的源时提示，由用户决定是否切换（与网页端一致） |
| 6 | **选集不再空白** | 修复 TV 上选集菜单空白、无法切换集数的问题 |
| 7 | **设置页退出登录** | 补上缺失的退出入口，并彻底清理本地身份 |
| 8 | **断开重登死循环** | 会话连续失败达阈值后熔断，不再反复弹登录框 |
| 9 | **豆瓣推荐直接播** | 与搜索结果完全同一套操作逻辑 |
| 10 | **失败可退出** | 搜不到源时给出原因和返回入口，不再无限转圈 |

---

## 关键改动

### 源测速，而不是看标签

上游只按分辨率标签排序源，但**实际体验的决定因素是带宽** —— 一个标着
1080p 却只有 300KB/s 的源，远不如 720p 但有 3MB/s 的源。

新增 `services/m3u8.ts` 的 `getVideoQualityInfo()`，用 `fetch` 读流采样下载速度
（单源最多 512KB，硬超时 4s），配合 `utils/sourceSorting.ts` 的共享排序规则
（速度差 <20% 时才比清晰度，避免"清晰但慢 10 倍"的倒挂）。

详情页和播放中的源选择器**共用同一份排序**，不会出现两处不一致。

### 点海报直接开播 + 自动续播

```
上游：海报 → 详情页 → 手动选源 → 点集数 → 播放
本 fork：海报 → 播放页 → 自动选源 + 按记录续播
```

`utils/resumeEpisode.ts` 把续播规则收在一处：显式集数 > 播放记录里的集数 >
第一集，结果统一夹在总集数内。

### 切源入口变得可达

上游的切源按钮在控制栏**最右边第 7 个**，图标还是个电视图标，TV 端焦点在
播放/暂停上，要按 5 次右键才够得到；而且控制栏一显示，遥控器按键全被吞掉。

现在：切源按钮**移到首位**（双向箭头图标 + 可选源数量角标），
**遥控器菜单键直达**源选择弹窗，弹窗按测速速度排序并标注每源速度。

### 修掉的几个真实缺陷

| 缺陷 | 根因 |
|---|---|
| 「最近播放」永不刷新 | `loadMoreData` 的 `!hasMore` 守卫把刷新永久拦死（该分类本就是一次性全量） |
| 播放记录写不进去 | 节流标记在保存**之前**置位，首次因时长未就绪而跳过后，接下来 10 秒全被丢弃 |
| 选集菜单空白 | `useState` 初始值依赖异步状态：挂载时 `currentEpisodeIndex` 还是 -1，分组算成 -1 → `slice(-30, 0)` → 空数组 |
| 退出后仍无法登录 | 退出失败时本地状态不变；401 自动恢复无限重试 |
| 搜不到源时死机 | `if (!detail) return <Loading/>` —— 无结果时无限转圈，没有退出入口 |

每个修复都配了**直接回归的单元测试**。

---

## 与上游的文件差异

```
app/
└── play.tsx                          失败兜底 UI、卸载强制存记录
components/
├── AccountSection.tsx         🆕    设置页账号区块（退出登录）
├── EpisodeSelectionModal.tsx        选集分组边界修复 + 空态提示
├── PlayerControls.tsx               控制栏：切源按钮前置 + 角标
├── SourceSelectionModal.tsx         源选择：按速度排序 + 速度标注
└── VideoCard.{tv,mobile,tablet}.tsx  卡片点击直达播放页
hooks/
└── useTVRemoteHandler.ts             遥控器菜单键直达源选择
services/
├── api.ts                           401 会话恢复：失败计数 + 熔断
└── m3u8.ts                    🆕    源测速（带宽采样 + 超时保护）
stores/
├── authStore.ts                     logout 强制清本地身份
├── detailStore.ts                   测速排序、最快源提示、豆瓣选最快
├── homeStore.ts                     最近播放刷新守卫修复
└── playerStore.ts                   续播解析、豆瓣分支、记录保存时序
utils/
├── episodeGrouping.ts         🆕    选集分组边界处理
├── resumeEpisode.ts           🆕    续播集数解析
└── sourceSorting.ts           🆕    源排序规则（详情页与播放中共用）
```

---

## 构建

仓库自带 Android TV 构建工作流，**无需本地安装 Android SDK**：
在 Actions 里手动触发 `Build TV APK`，产物自动发布为 `v<version>` Release。

工作流使用 RN/Expo 模板自带的 debug key 签名，产物可直接覆盖安装官方版本。

### 本地开发

```bash
yarn install
yarn start        # Expo TV 模式
yarn typecheck    # 类型检查
yarn lint         # ESLint
yarn test-ci      # Jest
```

---

## 技术栈

- [React Native TVOS](https://github.com/react-native-tvos/react-native-tvos) 0.74
- [Expo](https://expo.dev/) SDK 51 · [Expo Router](https://docs.expo.dev/router/introduction/) · [Expo AV](https://docs.expo.dev/versions/latest/sdk/av/)
- [Zustand](https://github.com/pmndrs/zustand) · TypeScript

---

## 致谢

- 上游作者 [orion-lib](https://github.com/orion-lib) 及所有贡献者 —— 本 fork 建立在他们的工作之上
- [lucide](https://lucide.dev/) 图标库 · React Native TVOS 社区

## 许可

遵循上游项目的许可协议。本 fork 的改动同样开源，欢迎参考与二次开发。
