import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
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
import * as Location from 'expo-location';
import type { ChatMessage, Coordinates } from '@kip/shared-types';
import { useKipTheme } from '../../src/theme/ThemeProvider';
import {
  KIP_BORDER_WIDTH,
  KIP_RADII,
  KIP_SPACING,
  KIP_TABULAR_NUMS,
  KIP_TOUCH_TARGET,
  KIP_TYPOGRAPHY,
} from '../../src/theme/tokens';
import { KipTopoBackdrop } from '../../src/components/KipTopoBackdrop';
import { formatDistance, useKipStore } from '../../src/store/useKipStore';
import { KipMascot } from '../../src/components/KipMascot';
import { getSharedLocalAiEngine } from '../../src/features/ai/modelManager';
import { haversineMeters } from '../../src/features/navigation/liveNavProgress';
import { ArrowUpIcon, MapIcon, PinIcon, StopIcon } from '../../src/components/KipIcons';
import { TactilePressable } from '../../src/components/KipUI';
import { Kicker } from '../../src/components/KipPanels';

interface SuggestedPlaceCard {
  id: string;
  name: string;
  subtitle: string;
  coords: Coordinates;
  distanceMeters: number | null;
}

const QUICK_QUESTIONS = [
  'Nearest places around me',
  'Nearest mall or coffee shop',
  'How far did I travel this week?',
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
  const clearMessages = useKipStore((s) => s.clearMessages);
  const loadedAiModelId = useKipStore((s) => s.loadedAiModelId);
  const activities = useKipStore((s) => s.activities);
  const offlineRegions = useKipStore((s) => s.offlineRegions);
  const offlineDestinations = useKipStore((s) => s.offlineDestinations);
  const savedPlaces = useKipStore((s) => s.savedPlaces);
  const addSavedPlace = useKipStore((s) => s.addSavedPlace);
  const userId = useKipStore((s) => (s.user.isGuest ? null : s.user.id));
  const currentLocation = useKipStore((s) => s.currentLocation);
  const setCurrentLocation = useKipStore((s) => s.setCurrentLocation);
  const units = useKipStore((s) => s.settings.units);
  const setPendingDestination = useKipStore((s) => s.setPendingDestination);
  const [placeCardsByMsgId, setPlaceCardsByMsgId] = useState<
    Record<string, SuggestedPlaceCard[]>
  >({});

  // Ensure Guide has a GPS fix for accurate nearest-place sorting
  useEffect(() => {
    if (currentLocation) return;
    let cancelled = false;
    void Location.getForegroundPermissionsAsync()
      .then(({ status }) => {
        if (cancelled || status !== 'granted') return null;
        return Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        });
      })
      .then((pos) => {
        if (cancelled || !pos) return;
        setCurrentLocation(
          {
            latitude: Number(pos.coords.latitude.toFixed(5)),
            longitude: Number(pos.coords.longitude.toFixed(5)),
          },
          pos.coords.accuracy ?? 15,
        );
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [currentLocation, setCurrentLocation]);

  const findMatchingLocalPlaces = useCallback(
    (prompt: string): SuggestedPlaceCard[] => {
      const lower = prompt.toLowerCase();
      const wantsPlace =
        /\b(nearest|near|closest|mall|coffee|cafe|hospital|pharmacy|gas|fuel|food|restaurant|park|hotel|bank|atm|store|shop|route|go to|take me|directions|places|home|work)\b/.test(
          lower,
        );
      if (!wantsPlace) return [];

      const keywords = lower
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter(
          (w) =>
            w.length >= 3 &&
            ![
              'the',
              'and',
              'for',
              'nearest',
              'near',
              'closest',
              'around',
              'route',
              'take',
              'directions',
              'find',
              'show',
              'places',
              'where',
            ].includes(w),
        );

      const pool: SuggestedPlaceCard[] = [];
      for (const p of savedPlaces) {
        if (p.deletedAt) continue;
        const coords = { latitude: p.latitude, longitude: p.longitude };
        pool.push({
          id: `saved_${p.id}`,
          name: p.name,
          subtitle: p.label === 'custom' ? 'Saved place' : p.label,
          coords,
          distanceMeters: currentLocation
            ? Math.round(haversineMeters(currentLocation, coords))
            : null,
        });
      }
      for (const d of offlineDestinations) {
        const coords = { latitude: d.latitude, longitude: d.longitude };
        pool.push({
          id: `dest_${d.id}`,
          name: d.name,
          subtitle: d.category || 'Local POI',
          coords,
          distanceMeters: currentLocation
            ? Math.round(haversineMeters(currentLocation, coords))
            : null,
        });
      }

      const filtered =
        keywords.length > 0
          ? pool.filter((item) => {
              const hay = `${item.name} ${item.subtitle}`.toLowerCase();
              return keywords.some((k) => hay.includes(k));
            })
          : pool;

      // Do NOT silently fall back to unrelated places when the user asked for a specific category (e.g. "mall")
      if (keywords.length > 0 && filtered.length === 0) {
        return [];
      }

      return filtered
        .sort((a, b) => (a.distanceMeters ?? Infinity) - (b.distanceMeters ?? Infinity))
        .slice(0, 3);
    },
    [currentLocation, offlineDestinations, savedPlaces],
  );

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
        // Smart Chat Tool 1: "Save my current location as <name>" / "Save parked car"
        const saveMatch = text.match(
          /^save\s+(?:my\s+)?(?:current\s+location|location|here|spot)?\s*(?:as\s+)?(.+)$/i,
        );
        if (saveMatch && currentLocation) {
          const placeName = saveMatch[1]?.trim() || 'Saved Spot';
          const nowTs = Date.now();
          addSavedPlace({
            id: `place_${nowTs}`,
            userId,
            name: placeName,
            label: 'custom',
            latitude: currentLocation.latitude,
            longitude: currentLocation.longitude,
            address: null,
            notes: 'Saved via KIP Guide',
            createdAt: nowTs,
            updatedAt: nowTs,
            deletedAt: null,
          });
          appendMessage({
            id: `m_a_${Date.now()}`,
            conversationId: 'default',
            role: 'assistant',
            content: `Saved your current GPS location as "${placeName}". You can now tap it directly from the Map chips.`,
            toolCallsUsed: [],
            modelId: loadedAiModelId,
            createdAt: Date.now(),
          });
          return;
        }

        // Smart Chat Tool 2: "Start timer" / "Start walking/running"
        if (/^start\s+(a\s+)?(timer|walk|walking|run|running|ride|cycling|trip)/i.test(text)) {
          appendMessage({
            id: `m_a_${Date.now()}`,
            conversationId: 'default',
            role: 'assistant',
            content: 'Opening the Record Timer tab so you can start your GPS session.',
            toolCallsUsed: [],
            modelId: loadedAiModelId,
            createdAt: Date.now(),
          });
          router.push('/(tabs)/record');
          return;
        }

        // Deterministic grounded tool: "Where am I?" / "My location" (0% hallucination)
        if (/\b(where am i|my location|current location|my gps|coordinates)\b/i.test(text)) {
          const gpsLine = currentLocation
            ? `Your current GPS is ${currentLocation.latitude.toFixed(5)}, ${currentLocation.longitude.toFixed(5)}.`
            : 'GPS has not locked yet. Open the Map tab to acquire your location.';
          const nearest = currentLocation
            ? offlineDestinations
                .map((d) => ({
                  name: d.name,
                  dist: haversineMeters(currentLocation, {
                    latitude: d.latitude,
                    longitude: d.longitude,
                  }),
                }))
                .sort((a, b) => a.dist - b.dist)[0]
            : null;
          appendMessage({
            id: `m_a_${Date.now()}`,
            conversationId: 'default',
            role: 'assistant',
            content: nearest
              ? `${gpsLine} Nearest indexed landmark: ${nearest.name} (${formatDistance(nearest.dist, units)} away).`
              : gpsLine,
            toolCallsUsed: [],
            modelId: loadedAiModelId,
            createdAt: Date.now(),
          });
          return;
        }

        // Deterministic grounded tool: "How far did I travel this week?" (0% hallucination)
        if (/\b(how far|distance|travel|trips?)\b.*\b(week|today|month|total)\b/i.test(text)) {
          const weekAgoTs = Date.now() - 7 * 24 * 60 * 60 * 1000;
          const recentTrips = activities.filter(
            (a) => !a.deletedAt && a.startedAt >= weekAgoTs,
          );
          const totalM = recentTrips.reduce((sum, a) => sum + a.distanceMeters, 0);
          appendMessage({
            id: `m_a_${Date.now()}`,
            conversationId: 'default',
            role: 'assistant',
            content:
              recentTrips.length > 0
                ? `This week you logged ${recentTrips.length} trip${recentTrips.length === 1 ? '' : 's'} totaling ${formatDistance(totalM, units)}.`
                : 'You have 0 recorded trips in the last 7 days. Start a trip on the Map or Record tab to track your distance.',
            toolCallsUsed: [],
            modelId: loadedAiModelId,
            createdAt: Date.now(),
          });
          return;
        }

        // Fast-path local place search: skip LLM inference when local places match
        const matchedPlaces = findMatchingLocalPlaces(text);
        if (matchedPlaces.length > 0) {
          const msgId = `m_a_${Date.now()}`;
          setPlaceCardsByMsgId((prev) => ({ ...prev, [msgId]: matchedPlaces }));
          appendMessage({
            id: msgId,
            conversationId: 'default',
            role: 'assistant',
            content: `Found ${matchedPlaces.length} local ${matchedPlaces.length === 1 ? 'place' : 'places'} in your offline map. Tap Route to navigate:`,
            toolCallsUsed: [],
            modelId: loadedAiModelId,
            createdAt: Date.now(),
          });
          return;
        }

        const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
        const weekActivities = activities.filter(
          (a) => !a.deletedAt && a.startedAt >= weekAgo,
        );
        const weekDistanceMeters = Math.round(
          weekActivities.reduce((sum, a) => sum + a.distanceMeters, 0),
        );

        const nearbyLandmarks = currentLocation
          ? offlineDestinations
              .map((d) => ({
                name: d.name,
                category: d.category,
                distanceKm: Number(
                  (
                    haversineMeters(currentLocation, {
                      latitude: d.latitude,
                      longitude: d.longitude,
                    }) / 1000
                  ).toFixed(2),
                ),
              }))
              .sort((a, b) => a.distanceKm - b.distanceKm)
              .slice(0, 6)
          : [];

        const contextSummary = JSON.stringify({
          currentGps: currentLocation
            ? {
                latitude: currentLocation.latitude,
                longitude: currentLocation.longitude,
              }
            : null,
          nearbyLandmarks,
          activitiesCount: activities.filter((a) => !a.deletedAt).length,
          thisWeekTrips: weekActivities.length,
          thisWeekDistanceKm: Number((weekDistanceMeters / 1000).toFixed(2)),
          downloadedMaps: offlineRegions
            .filter((r) => r.navigationReady)
            .map((r) => r.name),
        });

        const response = await engineRef.current.generateReply({
          history: messages,
          userPrompt: text,
          authorizedContextSummary: contextSummary,
        });

        // Do not append an empty/cancelled reply if the user tapped Stop
        if (!response.ok && !response.content) {
          return;
        }

        const msgId = `m_a_${Date.now()}`;
        appendMessage({
          id: msgId,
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
    [
      activities,
      addSavedPlace,
      appendMessage,
      currentLocation,
      findMatchingLocalPlaces,
      input,
      loadedAiModelId,
      messages,
      offlineRegions,
      router,
      thinking,
      userId,
    ],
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
          {!isUser && (placeCardsByMsgId[item.id]?.length ?? 0) > 0 ? (
            <View style={styles.placeCardsCol}>
              {placeCardsByMsgId[item.id]!.map((place) => (
                <View
                  key={place.id}
                  style={[
                    styles.placeCard,
                    {
                      backgroundColor: colors.background,
                      borderColor: colors.border,
                    },
                  ]}
                >
                  <PinIcon size={15} color={colors.primary} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text
                      style={[KIP_TYPOGRAPHY.subhead, { color: colors.text }]}
                      numberOfLines={1}
                    >
                      {place.name}
                    </Text>
                    <Text
                      style={[
                        KIP_TYPOGRAPHY.footnote,
                        KIP_TABULAR_NUMS,
                        { color: colors.textSecondary },
                      ]}
                      numberOfLines={1}
                    >
                      {place.distanceMeters != null
                        ? `${formatDistance(place.distanceMeters, units)} · ${place.subtitle}`
                        : place.subtitle}
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => {
                      setPendingDestination({
                        name: place.name,
                        coords: place.coords,
                      });
                      router.push('/(tabs)');
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`Route to ${place.name}`}
                    style={[
                      styles.placeRouteBtn,
                      { backgroundColor: colors.primary },
                    ]}
                  >
                    <Text
                      style={[KIP_TYPOGRAPHY.caption, { color: colors.onPrimary }]}
                    >
                      ROUTE
                    </Text>
                  </Pressable>
                </View>
              ))}
            </View>
          ) : !isUser ? (
            <Pressable
              onPress={() => router.push('/(tabs)')}
              accessibilityRole="button"
              accessibilityLabel="Open Map to set destination"
              style={({ pressed }) => [
                styles.routeActionPill,
                {
                  backgroundColor: pressed
                    ? colors.primaryContainer
                    : colors.surfaceContainerHigh,
                },
              ]}
            >
              <MapIcon size={14} color={colors.primary} />
              <Text
                style={[KIP_TYPOGRAPHY.caption, { color: colors.primary }]}
              >
                ROUTE ON MAP
              </Text>
            </Pressable>
          ) : null}
        </View>
      );
    },
    [
      colors.background,
      colors.border,
      colors.onPrimary,
      colors.primary,
      colors.primaryContainer,
      colors.surface,
      colors.surfaceContainerHigh,
      colors.text,
      colors.textSecondary,
      placeCardsByMsgId,
      router,
      setPendingDestination,
      units,
    ],
  );

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: colors.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 8 : 0}
    >
      <KipTopoBackdrop />

      {/* Clean single-row editorial header (1 intelligent offline model) */}
      <View
        style={[
          styles.headerWrap,
          {
            paddingTop: Math.max(insets.top + KIP_SPACING.sm, KIP_SPACING.lg),
            borderBottomColor: colors.separator,
          },
        ]}
      >
        <View style={styles.compactHeader}>
          <KipMascot state={thinking ? 'thinking' : 'idle'} size={30} />
          <View style={styles.headerTitleCol}>
            <Text
              style={[KIP_TYPOGRAPHY.title2, { color: colors.text }]}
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
                  : 'OFFLINE · INTELLIGENT GUIDE'}
            </Text>
          </View>
          {messages.length > 0 ? (
            <Pressable
              onPress={() => {
                Alert.alert(
                  'Clear chat history?',
                  'This deletes your local KIP Guide messages on this device.',
                  [
                    { text: 'Cancel', style: 'cancel' },
                    {
                      text: 'Clear',
                      style: 'destructive',
                      onPress: () => {
                        clearMessages();
                        setPlaceCardsByMsgId({});
                      },
                    },
                  ],
                );
              }}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Clear local chat history"
              style={[
                styles.clearChatBtn,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                },
              ]}
            >
              <Text style={[KIP_TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                CLEAR
              </Text>
            </Pressable>
          ) : null}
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
                  style={[KIP_TYPOGRAPHY.caption, { color: colors.primary }]}
                >
                  THINKING{thinkingDots}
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
            paddingBottom: 12,
          },
        ]}
      >
        <View
          style={[
            styles.composerBox,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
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
            onPress={
              thinking
                ? () => void engineRef.current.cancelGeneration()
                : () => void handleSend()
            }
            disabled={!thinking && !canSend}
            hitSlop={6}
            accessibilityLabel={thinking ? 'Stop generating' : 'Send prompt'}
            contentStyle={[
              styles.sendBtn,
              {
                backgroundColor: thinking
                  ? colors.danger
                  : canSend
                    ? colors.primary
                    : colors.surfaceContainerHighest,
              },
            ]}
          >
            {thinking ? (
              <StopIcon size={16} color="#FFFFFF" />
            ) : (
              <ArrowUpIcon
                size={18}
                color={canSend ? colors.onPrimary : colors.textTertiary}
              />
            )}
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
    paddingBottom: KIP_SPACING.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  compactHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: KIP_SPACING.md,
  },
  routeActionPill: {
    marginTop: KIP_SPACING.sm,
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: KIP_SPACING.sm,
    paddingVertical: 6,
    borderRadius: KIP_RADII.sm,
  },
  placeCardsCol: {
    marginTop: KIP_SPACING.sm,
    gap: KIP_SPACING.sm,
  },
  placeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: KIP_SPACING.sm,
    padding: KIP_SPACING.sm,
    borderRadius: KIP_RADII.sm,
    borderWidth: KIP_BORDER_WIDTH,
  },
  placeRouteBtn: {
    paddingHorizontal: KIP_SPACING.md,
    paddingVertical: 8,
    borderRadius: KIP_RADII.sm,
  },
  headerTitleCol: {
    flex: 1,
    minWidth: 0,
  },
  clearChatBtn: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: KIP_RADII.sm,
    borderWidth: KIP_BORDER_WIDTH,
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
    gap: KIP_SPACING.sm,
    minHeight: 50,
    paddingLeft: KIP_SPACING.lg,
    paddingRight: 5,
    paddingVertical: 4,
    borderRadius: KIP_RADII.pill,
    borderWidth: KIP_BORDER_WIDTH,
  },
  input: {
    flex: 1,
    paddingVertical: 6,
  },
  sendBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
