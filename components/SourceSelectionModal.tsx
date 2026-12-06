import React from "react";
import { View, Text, StyleSheet, Modal, FlatList } from "react-native";
import { StyledButton } from "./StyledButton";
import useDetailStore from "@/stores/detailStore";
import usePlayerStore from "@/stores/playerStore";
import { sortSourcesByQuality } from "@/utils/sourceSorting";
import Logger from '@/utils/Logger';

const logger = Logger.withTag('SourceSelectionModal');

export const SourceSelectionModal: React.FC = () => {
  const { showSourceModal, setShowSourceModal, loadVideo, currentEpisodeIndex, status } = usePlayerStore();
  const { searchResults, detail, setDetail } = useDetailStore();

  // 按「速度 → 清晰度 → 延迟」排序，最快的排最前，方便直接选
  const sortedSources = React.useMemo(
    () => sortSourcesByQuality(searchResults),
    [searchResults]
  );

  const onSelectSource = (item: (typeof sortedSources)[number]) => {
    logger.debug("onSelectSource", item.source, detail?.source);
    if (item.source !== detail?.source) {
      setDetail(item);

      // Reload the video with the new source, preserving current position
      const currentPosition = status?.isLoaded ? status.positionMillis : undefined;
      loadVideo({
        source: item.source,
        id: item.id.toString(),
        episodeIndex: currentEpisodeIndex,
        title: item.title,
        position: currentPosition
      });
    }
    setShowSourceModal(false);
  };

  const onClose = () => {
    setShowSourceModal(false);
  };

  return (
    <Modal visible={showSourceModal} transparent={true} animationType="slide" onRequestClose={onClose}>
      <View style={styles.modalContainer}>
        <View style={styles.modalContent}>
          <Text style={styles.modalTitle}>选择播放源（按速度排序）</Text>
          <FlatList
            data={sortedSources}
            numColumns={2}
            contentContainerStyle={styles.sourceList}
            keyExtractor={(item, index) => `source-${item.source}-${index}`}
            renderItem={({ item }) => {
              const isCurrent = detail?.source === item.source;
              const badges = [item.resolution, item.loadSpeed].filter(Boolean).join(' · ');
              return (
                <StyledButton
                  onPress={() => onSelectSource(item)}
                  isSelected={isCurrent}
                  hasTVPreferredFocus={isCurrent}
                  style={styles.sourceItem}
                >
                  <View style={styles.sourceItemInner}>
                    <Text style={styles.sourceName} numberOfLines={1}>
                      {item.source_name}
                      {isCurrent ? "（当前）" : ""}
                    </Text>
                    {badges ? <Text style={styles.sourceMeta}>{badges}</Text> : null}
                  </View>
                </StyledButton>
              );
            }}
          />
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
  },
  sourceList: {
    paddingBottom: 20,
  },
  sourceItem: {
    flex: 1,
    margin: 4,
    minHeight: 64,
  },
  sourceItemInner: {
    alignItems: "center",
    justifyContent: "center",
  },
  sourceName: {
    color: "white",
    fontSize: 14,
    fontWeight: "600",
  },
  sourceMeta: {
    color: "#9ccc65",
    fontSize: 11,
    marginTop: 2,
  },
});
