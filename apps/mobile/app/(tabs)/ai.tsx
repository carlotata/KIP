import React, { useRef, useState } from 'react';
import {
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useKipTheme } from '../../src/theme/ThemeProvider';
import { KIP_RADII, KIP_SPACING, KIP_TYPOGRAPHY } from '../../src/theme/tokens';
import { useKipStore } from '../../src/store/useKipStore';
import { KipMascot } from '../../src/components/KipMascot';
import { KipLocalAIEngine } from '../../src/features/ai/localAiEngine';

const SUGGESTED_PROMPTS = [
  'Summarize my recent activities',
  'Which offline regions are navigation-ready?',
  'Explain my weekly distance progress',
];

export default function KipAiScreen() {
  const { colors } = useKipTheme();
  const engineRef = useRef(new KipLocalAIEngine());
  const [input, setInput] = useState('');
  const [thinking, setThinking] = useState(false);

  const messages = useKipStore((s) => s.messages);
  const appendMessage = useKipStore((s) => s.appendMessage);
  const loadedAiModelId = useKipStore((s) => s.loadedAiModelId);
  const isOffline = useKipStore((s) => s.isOffline);
  const activities = useKipStore((s) => s.activities);
  const offlineRegions = useKipStore((s) => s.offlineRegions);

  const handleSend = async (promptText?: string) => {
    const text = (promptText ?? input).trim();
    if (!text || thinking) return;

    setInput('');
    const now = Date.now();
    appendMessage({
      id: `m_u_${now}`,
      conversationId: 'default',
      role: 'user',
      content: text,
      toolCallsUsed: [],
      modelId: loadedAiModelId,
      createdAt: now,
    });

    setThinking(true);
    const contextSummary = JSON.stringify({
      activitiesCount: activities.length,
      offlineRegionsCount: offlineRegions.length,
      navigationReadyRegions: offlineRegions.filter((r) => r.navigationReady).map((r) => r.name),
    });

    const response = await engineRef.current.generateReply({
      history: messages,
      userPrompt: text,
      authorizedContextSummary: contextSummary,
    });

    appendMessage({
      id: `m_a_${Date.now()}`,
      conversationId: 'default',
      role: 'assistant',
      content: response.recoveryAction
        ? `${response.content}\n\nNext step: ${response.recoveryAction}`
        : response.content,
      toolCallsUsed: [],
      modelId: response.modelId,
      createdAt: Date.now(),
    });
    setThinking(false);
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={[styles.statusBar, { backgroundColor: colors.surface, borderBottomColor: colors.border }]}>
        <KipMascot state={thinking ? 'thinking' : loadedAiModelId ? 'idle' : 'error'} size={42} />
        <View style={{ flex: 1 }}>
          <Text style={[KIP_TYPOGRAPHY.h3, { color: colors.text }]}>KIP On-Device AI</Text>
          <Text style={[KIP_TYPOGRAPHY.caption, { color: loadedAiModelId ? colors.secondary : colors.accent }]}>
            {loadedAiModelId
              ? `Loaded locally: ${loadedAiModelId}`
              : 'No local GGUF model loaded · Zero cloud fallback'}
          </Text>
        </View>
        <Text style={[KIP_TYPOGRAPHY.caption, { color: colors.textMuted }]}>
          {isOffline ? 'Offline' : 'Online'}
        </Text>
      </View>

      <FlatList
        data={messages}
        keyExtractor={(m) => m.id}
        contentContainerStyle={styles.chatList}
        ListEmptyComponent={
          <View style={styles.emptyPrompts}>
            <Text style={[KIP_TYPOGRAPHY.body, { color: colors.textMuted, marginBottom: 12 }]}>
              Ask KIP about your journeys, navigation, or offline maps. Install a compatible GGUF
              model in Profile → AI Models to enable on-device inference.
            </Text>
            {SUGGESTED_PROMPTS.map((p) => (
              <Pressable
                key={p}
                onPress={() => handleSend(p)}
                style={[styles.promptChip, { backgroundColor: colors.surface, borderColor: colors.border }]}
              >
                <Text style={[KIP_TYPOGRAPHY.body, { color: colors.text }]}>{p}</Text>
              </Pressable>
            ))}
          </View>
        }
        renderItem={({ item }) => {
          const isUser = item.role === 'user';
          return (
            <View
              style={[
                styles.bubble,
                {
                  alignSelf: isUser ? 'flex-end' : 'flex-start',
                  backgroundColor: isUser ? colors.secondary : colors.surface,
                  borderColor: colors.border,
                },
              ]}
            >
              <Text style={[KIP_TYPOGRAPHY.body, { color: isUser ? colors.textInverse : colors.text }]}>
                {item.content}
              </Text>
            </View>
          );
        }}
      />

      {thinking ? (
        <View style={styles.thinkingRow}>
          <Text style={[KIP_TYPOGRAPHY.caption, { color: colors.secondary }]}>KIP is thinking locally...</Text>
          <Pressable onPress={() => void engineRef.current.cancelGeneration()}>
            <Text style={[KIP_TYPOGRAPHY.caption, { color: colors.danger }]}>Cancel</Text>
          </Pressable>
        </View>
      ) : null}

      <View style={[styles.inputRow, { backgroundColor: colors.surface, borderTopColor: colors.border }]}>
        <TextInput
          value={input}
          onChangeText={setInput}
          placeholder="Ask KIP..."
          placeholderTextColor={colors.textMuted}
          style={[styles.input, { color: colors.text, backgroundColor: colors.background, borderColor: colors.border }]}
        />
        <Pressable
          onPress={() => void handleSend()}
          style={[styles.sendBtn, { backgroundColor: colors.secondary }]}
        >
          <Text style={{ color: colors.textInverse, fontWeight: '700' }}>Send</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  statusBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: KIP_SPACING.md,
    padding: KIP_SPACING.md,
    borderBottomWidth: 1,
  },
  chatList: { padding: KIP_SPACING.lg, gap: KIP_SPACING.sm },
  emptyPrompts: { gap: KIP_SPACING.sm, paddingTop: KIP_SPACING.md },
  promptChip: {
    padding: KIP_SPACING.md,
    borderRadius: KIP_RADII.md,
    borderWidth: 1,
  },
  bubble: {
    maxWidth: '85%',
    padding: KIP_SPACING.md,
    borderRadius: KIP_RADII.lg,
    borderWidth: 1,
  },
  thinkingRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: KIP_SPACING.lg,
    paddingVertical: 6,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: KIP_SPACING.sm,
    padding: KIP_SPACING.md,
    borderTopWidth: 1,
  },
  input: {
    flex: 1,
    borderWidth: 1,
    borderRadius: KIP_RADII.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  sendBtn: {
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: KIP_RADII.md,
  },
});
