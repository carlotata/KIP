import React, { useRef, useState } from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useKipTheme } from '../../src/theme/ThemeProvider';
import { KIP_RADII, KIP_SPACING, KIP_TYPOGRAPHY } from '../../src/theme/tokens';
import { useKipStore } from '../../src/store/useKipStore';
import { KipMascot } from '../../src/components/KipMascot';
import { KipLocalAIEngine } from '../../src/features/ai/localAiEngine';
import {
  CpuIcon,
  SendIcon,
  SparkleAiIcon,
  WifiOffIcon,
} from '../../src/components/KipIcons';
import { KipBadge, KipCard } from '../../src/components/KipUI';

const SUGGESTED_PROMPTS = [
  'Summarize my recent activities',
  'Which offline regions are navigation-ready?',
  'Explain my weekly distance progress',
];

export default function KipAiScreen() {
  const { colors } = useKipTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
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
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {/* Companion Header */}
        <View
          style={[
            styles.header,
            {
              backgroundColor: colors.surface,
              borderBottomColor: colors.border,
              paddingTop: Math.max(insets.top + 10, 20),
            },
          ]}
        >
          <KipMascot state={thinking ? 'thinking' : loadedAiModelId ? 'idle' : 'error'} size={48} />
          <View style={{ flex: 1 }}>
            <Text style={[KIP_TYPOGRAPHY.h3, { color: colors.text }]}>KIP Companion</Text>
            <View style={{ flexDirection: 'row', gap: 6, marginTop: 4, flexWrap: 'wrap' }}>
              <KipBadge
                label={loadedAiModelId ? loadedAiModelId : 'No Model Loaded'}
                tone={loadedAiModelId ? 'secondary' : 'accent'}
                icon={<CpuIcon size={12} color={loadedAiModelId ? colors.secondary : colors.accent} />}
              />
              {isOffline ? (
                <KipBadge
                  label="Offline"
                  tone="neutral"
                  icon={<WifiOffIcon size={12} color={colors.textMuted} />}
                />
              ) : null}
            </View>
          </View>
          {!loadedAiModelId ? (
            <Pressable
              onPress={() => router.push('/(tabs)/profile')}
              style={[styles.setupBtn, { borderColor: colors.secondary }]}
            >
              <Text style={[KIP_TYPOGRAPHY.caption, { color: colors.secondary, fontWeight: '700' }]}>
                Models
              </Text>
            </Pressable>
          ) : null}
        </View>

        <FlatList
          data={messages}
          keyExtractor={(m) => m.id}
          contentContainerStyle={styles.chatList}
          ListEmptyComponent={
            <View style={styles.emptyWrap}>
              <KipMascot state="idle" size={88} />
              <Text style={[KIP_TYPOGRAPHY.h2, { color: colors.text, marginTop: 12 }]}>
                Private On-Device AI
              </Text>
              <Text
                style={[
                  KIP_TYPOGRAPHY.body,
                  { color: colors.textMuted, textAlign: 'center', marginTop: 6, marginBottom: 16 },
                ]}
              >
                KIP runs quantized GGUF models directly on your phone. Prompts never leave your
                device — zero cloud fallback.
              </Text>

              {SUGGESTED_PROMPTS.map((p) => (
                <Pressable
                  key={p}
                  onPress={() => void handleSend(p)}
                  style={[
                    styles.promptChip,
                    { backgroundColor: colors.surface, borderColor: colors.border },
                  ]}
                >
                  <SparkleAiIcon size={16} color={colors.secondary} />
                  <Text style={[KIP_TYPOGRAPHY.body, { color: colors.text, flex: 1 }]}>{p}</Text>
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
                    borderColor: isUser ? colors.secondary : colors.border,
                  },
                ]}
              >
                <Text
                  style={[
                    KIP_TYPOGRAPHY.body,
                    { color: isUser ? colors.textInverse : colors.text },
                  ]}
                >
                  {item.content}
                </Text>
              </View>
            );
          }}
        />

        {thinking ? (
          <KipCard style={styles.thinkingBanner}>
            <Text style={[KIP_TYPOGRAPHY.caption, { color: colors.secondary, fontWeight: '600' }]}>
              KIP is thinking locally...
            </Text>
            <Pressable onPress={() => void engineRef.current.cancelGeneration()}>
              <Text style={[KIP_TYPOGRAPHY.caption, { color: colors.danger, fontWeight: '700' }]}>
                Stop
              </Text>
            </Pressable>
          </KipCard>
        ) : null}

        <View
          style={[
            styles.inputRow,
            { backgroundColor: colors.surface, borderTopColor: colors.border },
          ]}
        >
          <TextInput
            value={input}
            onChangeText={setInput}
            placeholder="Ask KIP about your journeys or maps..."
            placeholderTextColor={colors.textMuted}
            style={[
              styles.input,
              { color: colors.text, backgroundColor: colors.background, borderColor: colors.border },
            ]}
          />
          <Pressable
            onPress={() => void handleSend()}
            accessibilityLabel="Send message"
            style={[styles.sendBtn, { backgroundColor: colors.secondary }]}
          >
            <SendIcon size={18} color={colors.textInverse} />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: KIP_SPACING.md,
    paddingHorizontal: KIP_SPACING.lg,
    paddingVertical: KIP_SPACING.md,
    paddingTop: KIP_SPACING.xl,
    borderBottomWidth: 1,
  },
  setupBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: KIP_RADII.pill,
    borderWidth: 1,
  },
  chatList: { padding: KIP_SPACING.lg, gap: KIP_SPACING.sm },
  emptyWrap: { alignItems: 'center', paddingTop: 20, gap: KIP_SPACING.sm },
  promptChip: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: KIP_SPACING.md,
    borderRadius: KIP_RADII.md,
    borderWidth: 1,
  },
  bubble: {
    maxWidth: '86%',
    padding: KIP_SPACING.md,
    borderRadius: KIP_RADII.lg,
    borderWidth: 1,
  },
  thinkingBanner: {
    marginHorizontal: KIP_SPACING.lg,
    marginBottom: KIP_SPACING.sm,
    paddingVertical: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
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
    borderRadius: KIP_RADII.pill,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 15,
  },
  sendBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
