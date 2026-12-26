import React, { useCallback, useEffect, useRef, useState } from 'react';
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
import { useFocusEffect, useRouter } from 'expo-router';
import type { ChatMessage } from '@kip/shared-types';
import { useKipTheme } from '../../src/theme/ThemeProvider';
import {
  KIP_BORDER_WIDTH,
  KIP_RADII,
  KIP_SPACING,
  KIP_TOUCH_TARGET,
  KIP_TYPOGRAPHY,
} from '../../src/theme/tokens';
import { KipTopoBackdrop } from '../../src/components/KipTopoBackdrop';
import { useKipStore } from '../../src/store/useKipStore';
import { KipMascot } from '../../src/components/KipMascot';
import { getSharedLocalAiEngine } from '../../src/features/ai/modelManager';
import { ArrowUpIcon, CpuIcon, StopIcon } from '../../src/components/KipIcons';
import { TactilePressable } from '../../src/components/KipUI';
import { Kicker } from '../../src/components/KipPanels';

const QUICK_QUESTIONS = [
  'How far did I travel this week?',
  'Which local map areas are downloaded?',
  'Summarize my saved trips',
];

export default function KipAiScreen() {
  const { colors } = useKipTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const engineRef = useRef(getSharedLocalAiEngine());
  const listRef = useRef<FlatList<ChatMessage>>(null);
  const inputRef = useRef<TextInput>(null);
  const [input, setInput] = useState('');
  const [thinking, setThinking] = useState(false);
  const [thinkingDots, setThinkingDots] = useState('.');

  // Auto-pop keyboard when opening the Guide/Chat tab for immediate typing
  useFocusEffect(
    useCallback(() => {
      const t = setTimeout(() => {
        inputRef.current?.focus();
      }, 180);
      return () => clearTimeout(t);
    }, []),
  );

  // Subtle animated thinking dots while KIP is generating locally
  useEffect(() => {
    if (!thinking) {
      setThinkingDots('.');
      return;
    }
    const id = setInterval(() => {
      setThinkingDots((prev) => (prev.length >= 3 ? '.' : `${prev}.`));
    }, 380);
    return () => clearInterval(id);
  }, [thinking]);

  const messages = useKipStore((s) => s.messages);
  const appendMessage = useKipStore((s) => s.appendMessage);
  const loadedAiModelId = useKipStore((s) => s.loadedAiModelId);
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
          downloadedMaps: offlineRegions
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
            ? `${response.content}\n\n${response.recoveryAction}`
            : response.content,
          toolCallsUsed: [],
          modelId: response.modelId,
          createdAt: Date.now(),
        });
      } finally {
        setThinking(false);
      }
    },
    [activities.length, appendMessage, input, loadedAiModelId, messages, offlineRegions, thinking],
  );

  const renderMessageItem = useCallback(
    ({ item }: { item: ChatMessage }) => {
      const isUser = item.role === 'user';
      return (
        <View
          style={[
            styles.bubble,
            isUser
              ? [
                  styles.bubbleUser,
                  { backgroundColor: colors.primary },
                ]
              : [
                  styles.bubbleAi,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                  },
                ],
          ]}
        >
          <Text
            style={[
              KIP_TYPOGRAPHY.body,
              { color: isUser ? colors.onPrimary : colors.text },
            ]}
          >
            {item.content}
          </Text>
        </View>
      );
    },
    [colors.border, colors.onPrimary, colors.primary, colors.surface, colors.text],
  );

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: colors.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 8 : 0}
    >
      <KipTopoBackdrop />

      {/* Compact single-row cartridge header */}
      <View
        style={[
          styles.headerWrap,
          { paddingTop: Math.max(insets.top + 8, 14) },
        ]}
      >
        <View
          style={[
            styles.compactHeader,
            {
              backgroundColor: colors.shell,
              borderColor: colors.border,
              borderBottomColor: colors.shellShadow,
            },
          ]}
        >
          <KipMascot state={thinking ? 'thinking' : 'idle'} size={30} />
          <View style={styles.headerTitleCol}>
            <Text
              style={[KIP_TYPOGRAPHY.headline, { color: colors.text }]}
              numberOfLines={1}
            >
              KIP Guide
            </Text>
            <Text
              style={[KIP_TYPOGRAPHY.caption, { color: colors.primary }]}
              numberOfLines={1}
            >
              {thinking
                ? `THINKING${thinkingDots}`
                : loadedAiModelId
                  ? 'OFFLINE · MODEL READY'
                  : '100% PRIVATE · OFFLINE'}
            </Text>
          </View>
          <TactilePressable
            onPress={() => router.push('/(tabs)/profile')}
            haptic="light"
            accessibilityLabel="Load offline AI model"
            contentStyle={[
              styles.modelsBtn,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
              },
            ]}
          >
            <CpuIcon size={14} color={colors.primary} />
            <Text
              style={[
                KIP_TYPOGRAPHY.caption,
                { color: colors.text, fontWeight: '800' },
              ]}
            >
              MODELS
            </Text>
          </TactilePressable>
        </View>
      </View>

      <FlatList
        ref={listRef}
        data={messages}
        keyExtractor={(m) => m.id}
        renderItem={renderMessageItem}
        contentContainerStyle={styles.chatList}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        onContentSizeChange={() => {
          if (messages.length > 0 || thinking) {
            listRef.current?.scrollToEnd({ animated: true });
          }
        }}
        ListFooterComponent={
          thinking ? (
            <View
              style={[
                styles.thinkingBubble,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                },
              ]}
            >
              <KipMascot state="thinking" size={28} />
              <View style={{ flex: 1 }}>
                <Text
                  style={[
                    KIP_TYPOGRAPHY.caption,
                    { color: colors.primary, fontWeight: '800' },
                  ]}
                >
                  THINKING MODE{thinkingDots}
                </Text>
                <Text
                  style={[
                    KIP_TYPOGRAPHY.footnote,
                    { color: colors.textSecondary },
                  ]}
                >
                  Processing privately on your device
                </Text>
              </View>
              <TactilePressable
                onPress={() => void engineRef.current.cancelGeneration()}
                accessibilityLabel="Stop generating"
                contentStyle={[
                  styles.stopBtn,
                  { backgroundColor: colors.dangerMuted },
                ]}
              >
                <StopIcon size={12} color={colors.danger} />
                <Text
                  style={[KIP_TYPOGRAPHY.caption, { color: colors.danger }]}
                >
                  Stop
                </Text>
              </TactilePressable>
            </View>
          ) : null
        }
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <View style={styles.quickKicker}>
              <Kicker>01 / QUICK ASKS</Kicker>
            </View>

            <View style={styles.quickCol}>
              {QUICK_QUESTIONS.map((q) => (
                <Pressable
                  key={q}
                  onPress={() => void handleSend(q)}
                  style={({ pressed }) => [
                    styles.quickChip,
                    {
                      backgroundColor: pressed
                        ? colors.surfacePressed
                        : colors.surface,
                      borderColor: colors.border,
                      borderBottomColor: colors.shellShadow,
                    },
                  ]}
                >
                  <Text
                    style={[
                      KIP_TYPOGRAPHY.subhead,
                      { color: colors.text, fontWeight: '600' },
                    ]}
                  >
                    {q}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        }
      />

      {/* Clean Non-Overlapping Bottom Input Dock */}
      <Pressable
        onPress={() => inputRef.current?.focus()}
        style={[
          styles.composerWrap,
          {
            backgroundColor: colors.background,
            paddingBottom: Math.max(insets.bottom, 12),
          },
        ]}
      >
        <View
          style={[
            styles.composerBox,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              borderBottomColor: colors.shellShadow,
            },
          ]}
        >
          <TextInput
            ref={inputRef}
            value={input}
            onChangeText={setInput}
            placeholder="Ask KIP about your routes or trips..."
            placeholderTextColor={colors.textTertiary}
            returnKeyType="send"
            onSubmitEditing={() => void handleSend()}
            style={[KIP_TYPOGRAPHY.body, styles.input, { color: colors.text }]}
          />
          <TactilePressable
            onPress={() => void handleSend()}
            disabled={!canSend}
            accessibilityLabel="Send prompt"
            contentStyle={[
              styles.sendBtn,
              {
                backgroundColor: canSend
                  ? colors.primary
                  : colors.surfaceContainerHighest,
              },
            ]}
          >
            <ArrowUpIcon
              size={18}
              color={canSend ? colors.onPrimary : colors.textTertiary}
            />
          </TactilePressable>
        </View>
      </Pressable>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  headerWrap: {
    paddingHorizontal: KIP_SPACING.lg,
    paddingBottom: KIP_SPACING.xs,
  },
  compactHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: KIP_RADII.md,
    borderWidth: KIP_BORDER_WIDTH,
    borderBottomWidth: 3.5,
  },
  headerTitleCol: {
    flex: 1,
    minWidth: 0,
  },
  quickKicker: {
    alignSelf: 'flex-start',
  },
  modelsBtn: {
    minHeight: KIP_TOUCH_TARGET,
    paddingHorizontal: 12,
    borderRadius: KIP_RADII.sm,
    borderWidth: KIP_BORDER_WIDTH,
    borderBottomWidth: 2.5,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  chatList: {
    paddingHorizontal: KIP_SPACING.lg,
    paddingVertical: KIP_SPACING.sm,
    gap: 10,
    flexGrow: 1,
  },
  emptyBox: {
    alignItems: 'center',
    paddingTop: KIP_SPACING.sm,
  },
  thinkingBubble: {
    marginTop: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 16,
    borderBottomLeftRadius: 4,
    borderWidth: KIP_BORDER_WIDTH,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  quickCol: {
    width: '100%',
    gap: 8,
    marginTop: KIP_SPACING.sm,
  },
  quickChip: {
    minHeight: KIP_TOUCH_TARGET,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: KIP_RADII.md,
    borderWidth: KIP_BORDER_WIDTH,
    borderBottomWidth: 3,
    justifyContent: 'center',
  },
  bubble: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 16,
    maxWidth: '86%',
  },
  bubbleUser: {
    alignSelf: 'flex-end',
    borderBottomRightRadius: 4,
  },
  bubbleAi: {
    alignSelf: 'flex-start',
    borderWidth: KIP_BORDER_WIDTH,
    borderBottomLeftRadius: 4,
  },
  thinkingBar: {
    marginHorizontal: KIP_SPACING.lg,
    marginBottom: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: KIP_RADII.md,
    borderWidth: KIP_BORDER_WIDTH,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  thinkingLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  stopBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: KIP_RADII.sm,
  },
  composerWrap: {
    paddingHorizontal: KIP_SPACING.lg,
    paddingTop: 6,
    paddingBottom: 12,
  },
  composerBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 52,
    paddingLeft: 14,
    paddingRight: 6,
    borderRadius: KIP_RADII.md,
    borderWidth: KIP_BORDER_WIDTH,
    borderBottomWidth: 3.5,
  },
  input: {
    flex: 1,
    paddingVertical: 8,
  },
  sendBtn: {
    width: KIP_TOUCH_TARGET,
    height: KIP_TOUCH_TARGET,
    borderRadius: KIP_RADII.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
