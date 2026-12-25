import React, { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import type { ChatMessage } from '@kip/shared-types';
import { useKipTheme } from '../../src/theme/ThemeProvider';
import {
  KIP_HAIRLINE,
  KIP_ICON_BADGE_COLORS,
  KIP_RADII,
  KIP_SPACING,
  KIP_TABULAR_NUMS,
  KIP_TOUCH_TARGET,
  KIP_TYPOGRAPHY,
} from '../../src/theme/tokens';
import { useKipStore } from '../../src/store/useKipStore';
import { KipMascot } from '../../src/components/KipMascot';
import { getSharedLocalAiEngine } from '../../src/features/ai/modelManager';
import {
  ActivityIcon,
  ArrowUpIcon,
  CpuIcon,
  LayersIcon,
  SparkleAiIcon,
  StopIcon,
  WifiOffIcon,
} from '../../src/components/KipIcons';
import {
  InsetGroupedSection,
  InsetRow,
  TactilePressable,
} from '../../src/components/KipUI';

const SUGGESTED_PROMPTS = [
  {
    text: 'Summarize my recent activities',
    kind: 'activity' as const,
  },
  {
    text: 'Which offline regions are navigation-ready?',
    kind: 'maps' as const,
  },
  {
    text: 'Explain my weekly distance progress',
    kind: 'ai' as const,
  },
];

function formatMessageTime(ts: number): string {
  return new Date(ts).toLocaleTimeString(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  });
}

export default function KipAiScreen() {
  const { colors, isDark, floatingShadow } = useKipTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const engineRef = useRef(getSharedLocalAiEngine());
  const listRef = useRef<FlatList<ChatMessage>>(null);
  const [input, setInput] = useState('');
  const [thinking, setThinking] = useState(false);

  const messages = useKipStore((s) => s.messages);
  const appendMessage = useKipStore((s) => s.appendMessage);
  const loadedAiModelId = useKipStore((s) => s.loadedAiModelId);
  const isOffline = useKipStore((s) => s.isOffline);
  const activities = useKipStore((s) => s.activities);
  const offlineRegions = useKipStore((s) => s.offlineRegions);

  const canSend = input.trim().length > 0 && !thinking;

  const handleSend = useCallback(
    async (promptText?: string) => {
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
      try {
        const contextSummary = JSON.stringify({
          activitiesCount: activities.length,
          offlineRegionsCount: offlineRegions.length,
          navigationReadyRegions: offlineRegions
            .filter((r) => r.navigationReady)
            .map((r) => r.name),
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
      } finally {
        setThinking(false);
      }
    },
    [
      activities.length,
      appendMessage,
      input,
      loadedAiModelId,
      messages,
      offlineRegions,
      thinking,
    ],
  );

  const renderMessageItem = useCallback(
    ({ item }: { item: ChatMessage }) => {
      const isUser = item.role === 'user';
      return (
        <View
          style={[
            styles.messageWrap,
            isUser ? styles.messageWrapUser : styles.messageWrapAssistant,
          ]}
        >
          <View
            style={[
              styles.bubble,
              isUser
                ? [
                    styles.bubbleUser,
                    { backgroundColor: colors.tint },
                  ]
                : [
                    styles.bubbleAssistant,
                    {
                      backgroundColor: colors.surface,
                      borderColor: isDark ? 'transparent' : colors.separator,
                      borderWidth: isDark ? 0 : KIP_HAIRLINE,
                    },
                  ],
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
          <Text
            style={[
              KIP_TYPOGRAPHY.caption,
              KIP_TABULAR_NUMS,
              styles.timestamp,
              {
                color: colors.textTertiary,
                textAlign: isUser ? 'right' : 'left',
              },
            ]}
          >
            {formatMessageTime(item.createdAt)}
          </Text>
        </View>
      );
    },
    [colors.separator, colors.surface, colors.text, colors.textInverse, colors.textTertiary, colors.tint, isDark],
  );

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        {/* Translucent Companion Top Header */}
        <View
          style={[
            styles.header,
            {
              backgroundColor: colors.chromeOverlay,
              borderBottomColor: colors.separator,
              paddingTop: insets.top + KIP_SPACING.sm,
            },
          ]}
        >
          <View
            style={[
              styles.avatarShell,
              { backgroundColor: colors.surfaceElevated },
            ]}
          >
            <KipMascot state={thinking ? 'thinking' : 'idle'} size={36} />
          </View>

          <View style={styles.headerMeta}>
            <Text
              accessibilityRole="header"
              style={[KIP_TYPOGRAPHY.headline, { color: colors.text }]}
            >
              KIP
            </Text>
            <View style={styles.statusRow}>
              <View
                style={[
                  styles.statusDotPill,
                  {
                    backgroundColor: loadedAiModelId
                      ? colors.successMuted
                      : colors.accentMuted,
                  },
                ]}
              >
                <View
                  style={[
                    styles.statusDot,
                    {
                      backgroundColor: loadedAiModelId
                        ? colors.success
                        : colors.accent,
                    },
                  ]}
                />
                <Text
                  style={[
                    KIP_TYPOGRAPHY.caption,
                    {
                      color: loadedAiModelId ? colors.success : colors.accent,
                    },
                  ]}
                  numberOfLines={1}
                  maxFontSizeMultiplier={1.2}
                >
                  {loadedAiModelId ?? 'No Model Loaded'}
                </Text>
              </View>

              {isOffline ? (
                <View
                  style={[
                    styles.statusDotPill,
                    { backgroundColor: colors.surfaceElevated },
                  ]}
                >
                  <WifiOffIcon size={11} color={colors.textSecondary} />
                  <Text
                    style={[
                      KIP_TYPOGRAPHY.caption,
                      { color: colors.textSecondary },
                    ]}
                    maxFontSizeMultiplier={1.2}
                  >
                    Offline
                  </Text>
                </View>
              ) : null}
            </View>
          </View>

          <TactilePressable
            onPress={() => router.push('/(tabs)/profile')}
            haptic="light"
            scaleTo={0.95}
            accessibilityRole="button"
            accessibilityLabel="Manage on-device AI models"
            contentStyle={[
              styles.modelsPillBtn,
              {
                backgroundColor: colors.surfaceElevated,
                borderColor: colors.separator,
              },
            ]}
          >
            <CpuIcon size={14} color={colors.tint} />
            <Text
              style={[
                KIP_TYPOGRAPHY.subhead,
                { color: colors.tint, fontWeight: '600' },
              ]}
              maxFontSizeMultiplier={1.2}
            >
              Models
            </Text>
          </TactilePressable>
        </View>

        {/* Airy Message Canvas */}
        <FlatList
          ref={listRef}
          data={messages}
          keyExtractor={(m) => m.id}
          renderItem={renderMessageItem}
          contentContainerStyle={styles.chatList}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          onContentSizeChange={() => {
            if (messages.length > 0) {
              listRef.current?.scrollToEnd({ animated: true });
            }
          }}
          ListEmptyComponent={
            <View style={styles.emptyWrap}>
              <KipMascot state="idle" size={82} />
              <Text
                style={[
                  KIP_TYPOGRAPHY.title2,
                  { color: colors.text, marginTop: KIP_SPACING.md, textAlign: 'center' },
                ]}
              >
                Private On-Device AI
              </Text>
              <Text
                style={[
                  KIP_TYPOGRAPHY.body,
                  {
                    color: colors.textSecondary,
                    textAlign: 'center',
                    marginTop: KIP_SPACING.xs,
                    maxWidth: 310,
                  },
                ]}
              >
                KIP runs quantized GGUF models directly on your phone. Prompts never leave your
                device — zero cloud fallback.
              </Text>

              <InsetGroupedSection
                title="Try Asking"
                style={styles.promptsSection}
              >
                {SUGGESTED_PROMPTS.map((item) => (
                  <InsetRow
                    key={item.text}
                    title={item.text}
                    icon={
                      item.kind === 'activity' ? (
                        <ActivityIcon size={16} color="#FFFFFF" />
                      ) : item.kind === 'maps' ? (
                        <LayersIcon size={16} color="#FFFFFF" />
                      ) : (
                        <SparkleAiIcon size={16} color="#FFFFFF" />
                      )
                    }
                    iconBg={
                      item.kind === 'activity'
                        ? KIP_ICON_BADGE_COLORS.explore
                        : item.kind === 'maps'
                          ? KIP_ICON_BADGE_COLORS.maps
                          : KIP_ICON_BADGE_COLORS.ai
                    }
                    showChevron
                    onPress={() => void handleSend(item.text)}
                  />
                ))}
              </InsetGroupedSection>
            </View>
          }
        />

        {/* Thinking Bar with 44pt Stop Button */}
        {thinking ? (
          <View
            style={[
              styles.thinkingBar,
              {
                backgroundColor: colors.surface,
                borderColor: colors.separator,
              },
            ]}
          >
            <View style={styles.thinkingLeft}>
              <ActivityIndicator size="small" color={colors.tint} />
              <Text
                style={[
                  KIP_TYPOGRAPHY.subhead,
                  { color: colors.textSecondary, fontWeight: '500' },
                ]}
              >
                KIP is thinking locally...
              </Text>
            </View>
            <TactilePressable
              onPress={() => void engineRef.current.cancelGeneration()}
              haptic="light"
              scaleTo={0.95}
              accessibilityRole="button"
              accessibilityLabel="Stop generating response"
              contentStyle={[
                styles.stopBtn,
                { backgroundColor: colors.dangerMuted },
              ]}
            >
              <StopIcon size={12} color={colors.danger} />
              <Text
                style={[
                  KIP_TYPOGRAPHY.subhead,
                  { color: colors.danger, fontWeight: '600' },
                ]}
              >
                Stop
              </Text>
            </TactilePressable>
          </View>
        ) : null}

        {/* Floating Pill Composer */}
        <View style={styles.composerDock}>
          <View
            style={[
              styles.composerPill,
              {
                backgroundColor: colors.chromeOverlay,
                borderColor: colors.borderSubtle,
              },
              floatingShadow,
            ]}
          >
            <TextInput
              value={input}
              onChangeText={setInput}
              placeholder="Ask KIP privately..."
              placeholderTextColor={colors.textTertiary}
              accessibilityLabel="Ask KIP privately"
              returnKeyType="send"
              onSubmitEditing={() => void handleSend()}
              style={[KIP_TYPOGRAPHY.body, styles.input, { color: colors.text }]}
            />
            <TactilePressable
              onPress={() => void handleSend()}
              disabled={!canSend}
              haptic="light"
              scaleTo={0.93}
              accessibilityRole="button"
              accessibilityLabel="Send message"
              contentStyle={[
                styles.sendBtn,
                {
                  backgroundColor: canSend
                    ? colors.tint
                    : colors.surfaceElevated,
                },
              ]}
            >
              <ArrowUpIcon
                size={19}
                color={canSend ? colors.textInverse : colors.textTertiary}
              />
            </TactilePressable>
          </View>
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
    paddingBottom: KIP_SPACING.md,
    borderBottomWidth: KIP_HAIRLINE,
  },
  avatarShell: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerMeta: {
    flex: 1,
    minWidth: 0,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 3,
    flexWrap: 'wrap',
  },
  statusDotPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: KIP_RADII.pill,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  modelsPillBtn: {
    minHeight: KIP_TOUCH_TARGET,
    paddingHorizontal: 14,
    borderRadius: KIP_RADII.pill,
    borderWidth: KIP_HAIRLINE,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  chatList: {
    paddingHorizontal: KIP_SPACING.lg,
    paddingTop: KIP_SPACING.lg,
    paddingBottom: KIP_SPACING.md,
    gap: KIP_SPACING.md,
    flexGrow: 1,
  },
  emptyWrap: {
    alignItems: 'center',
    paddingTop: KIP_SPACING.xl,
  },
  promptsSection: {
    width: '100%',
    marginTop: KIP_SPACING.xl,
  },
  messageWrap: {
    maxWidth: '84%',
  },
  messageWrapUser: {
    alignSelf: 'flex-end',
  },
  messageWrapAssistant: {
    alignSelf: 'flex-start',
  },
  bubble: {
    paddingHorizontal: 15,
    paddingVertical: 11,
    borderRadius: 20,
  },
  bubbleUser: {
    borderBottomRightRadius: 6,
  },
  bubbleAssistant: {
    borderBottomLeftRadius: 6,
  },
  timestamp: {
    marginTop: 4,
    paddingHorizontal: 6,
  },
  thinkingBar: {
    marginHorizontal: KIP_SPACING.lg,
    marginBottom: KIP_SPACING.sm,
    paddingLeft: KIP_SPACING.lg,
    paddingRight: 6,
    paddingVertical: 4,
    minHeight: 52,
    borderRadius: KIP_RADII.lg,
    borderWidth: KIP_HAIRLINE,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: KIP_SPACING.sm,
  },
  thinkingLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: KIP_SPACING.sm,
    flex: 1,
  },
  stopBtn: {
    minHeight: KIP_TOUCH_TARGET,
    paddingHorizontal: 14,
    borderRadius: KIP_RADII.pill,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  composerDock: {
    paddingHorizontal: KIP_SPACING.lg,
    paddingTop: KIP_SPACING.sm,
    paddingBottom: KIP_SPACING.md,
  },
  composerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: KIP_SPACING.sm,
    minHeight: 54,
    paddingLeft: 18,
    paddingRight: 5,
    paddingVertical: 5,
    borderRadius: 27,
    borderWidth: KIP_HAIRLINE,
  },
  input: {
    flex: 1,
    paddingVertical: 8,
  },
  sendBtn: {
    width: KIP_TOUCH_TARGET,
    height: KIP_TOUCH_TARGET,
    borderRadius: KIP_TOUCH_TARGET / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
