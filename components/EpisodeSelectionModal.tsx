import React, { useEffect, useState } from "react";
import { View, Text, StyleSheet, Modal, FlatList } from "react-native";
import { StyledButton } from "./StyledButton";
import usePlayerStore from "@/stores/playerStore";
import {
  EPISODE_GROUP_SIZE,
  getEpisodeGroupCount,
  getEpisodeGroupIndex,
} from "@/utils/episodeGrouping";

interface EpisodeSelectionModalProps {}

export const EpisodeSelectionModal: React.FC<EpisodeSelectionModalProps> = () => {
  const { showEpisodeModal, episodes, currentEpisodeIndex, playEpisode, setShowEpisodeModal } =
    usePlayerStore();

  const groupCount = getEpisodeGroupCount(episodes.length);
  // 当前播放集所在的分组（异常值都被夹到合法范围）
  const currentGroup = getEpisodeGroupIndex(currentEpisodeIndex, episodes.length);

  const [selectedEpisodeGroup, setSelectedEpisodeGroup] = useState(currentGroup);

  // 关键修复：
  // 旧实现是 `useState(Math.floor(currentEpisodeIndex / 30))` —— 只在组件挂载那一次
  // 计算。而 currentEpisodeIndex 的初始值是 -1，播放页一渲染本组件就挂载了，
  // 于是 group = -1，FlatList 拿到 episodes.slice(-30, 0) = [] → 菜单永远空白。
  // 现在跟随 currentEpisodeIndex 变化（loadVideo 是异步的，完成后才会有真实集数）。
  useEffect(() => {
    setSelectedEpisodeGroup(currentGroup);
  }, [currentGroup]);

  // 每次打开弹窗都回到「当前播放集」所在分组，而不是上次停留的分组
  useEffect(() => {
    if (showEpisodeModal) {
      setSelectedEpisodeGroup(currentGroup);
    }
  }, [showEpisodeModal, currentGroup]);

  const onSelectEpisode = (index: number) => {
    playEpisode(index);
    setShowEpisodeModal(false);
  };

  const onClose = () => {
    setShowEpisodeModal(false);
  };

  const visibleEpisodes = episodes.slice(
    selectedEpisodeGroup * EPISODE_GROUP_SIZE,
    (selectedEpisodeGroup + 1) * EPISODE_GROUP_SIZE
  );

  return (
    <Modal visible={showEpisodeModal} transparent={true} animationType="slide" onRequestClose={onClose}>
      <View style={styles.modalContainer}>
        <View style={styles.modalContent}>
          <Text style={styles.modalTitle}>
            选择剧集{episodes.length > 0 ? `（共 ${episodes.length} 集）` : ""}
          </Text>

          {groupCount > 1 && (
            <View style={styles.episodeGroupContainer}>
              {Array.from({ length: groupCount }, (_, groupIndex) => (
                <StyledButton
                  key={groupIndex}
                  text={`${groupIndex * EPISODE_GROUP_SIZE + 1}-${Math.min(
                    (groupIndex + 1) * EPISODE_GROUP_SIZE,
                    episodes.length
                  )}`}
                  onPress={() => setSelectedEpisodeGroup(groupIndex)}
                  isSelected={selectedEpisodeGroup === groupIndex}
                  style={styles.episodeGroupButton}
                  textStyle={styles.episodeGroupButtonText}
                />
              ))}
            </View>
          )}

          {visibleEpisodes.length === 0 ? (
            <Text style={styles.emptyText}>
              {episodes.length === 0 ? "暂无剧集信息，请稍后重试" : "本页没有剧集"}
            </Text>
          ) : (
            <FlatList
              data={visibleEpisodes}
              numColumns={5}
              contentContainerStyle={styles.episodeList}
              keyExtractor={(_, index) => `episode-${selectedEpisodeGroup * EPISODE_GROUP_SIZE + index}`}
              renderItem={({ item, index }) => {
                const absoluteIndex = selectedEpisodeGroup * EPISODE_GROUP_SIZE + index;
                return (
                  <StyledButton
                    text={item.title || `第 ${absoluteIndex + 1} 集`}
                    onPress={() => onSelectEpisode(absoluteIndex)}
                    isSelected={currentEpisodeIndex === absoluteIndex}
                    hasTVPreferredFocus={currentEpisodeIndex === absoluteIndex}
                    style={styles.episodeItem}
                    textStyle={styles.episodeItemText}
                  />
                );
              }}
            />
          )}
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalContainer: {
    flex: 1,
    flexDirection: "row",
    justifyContent: "flex-end",
    backgroundColor: "transparent",
  },
  modalContent: {
    width: 600,
    height: "100%",
    backgroundColor: "rgba(0, 0, 0, 0.85)",
    padding: 20,
  },
  modalTitle: {
    color: "white",
    marginBottom: 12,
    textAlign: "center",
    fontSize: 18,
    fontWeight: "bold",
  },
  episodeGroupContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    marginBottom: 12,
  },
  episodeGroupButton: {
    marginHorizontal: 4,
    marginBottom: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  episodeGroupButtonText: {
    fontSize: 12,
  },
  episodeList: {
    justifyContent: "flex-start",
    paddingBottom: 20,
  },
  episodeItem: {
    margin: 4,
    minWidth: 90,
    paddingHorizontal: 8,
    paddingVertical: 8,
  },
  episodeItemText: {
    fontSize: 13,
  },
  emptyText: {
    color: "#999",
    textAlign: "center",
    marginTop: 24,
    fontSize: 14,
  },
});
