import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { useKipTheme } from '../theme/ThemeProvider';
import {
  KIP_RADII,
  KIP_SPACING,
  KIP_TABULAR_NUMS,
  KIP_TYPOGRAPHY,
} from '../theme/tokens';
import {
  cancelApkUpdateDownload,
  checkForAppUpdate,
  checkForOtaUpdate,
  downloadAndInstallApkUpdate,
  fetchAndApplyOtaUpdate,
  getCurrentAppVersion,
  launchApkInstaller,
  type AppReleaseInfo,
} from '../services/appUpdater';
import { TactileButton } from './KipUI';
import { useUpdatePrompt } from '../features/updates/updatePrompt';

export interface UpdateModalProps {
  visible: boolean;
  onClose: () => void;
}

type ModalPhase =
  | 'checking'
  | 'ota-available'
  | 'ota-applying'
  | 'up-to-date'
  | 'available'
  | 'downloading'
  | 'installer-opened'
  | 'error';

export function UpdateModal({ visible, onClose }: UpdateModalProps) {
  const { colors } = useKipTheme();
  const [phase, setPhase] = useState<ModalPhase>('checking');
  const [release, setRelease] = useState<AppReleaseInfo | null>(null);
  const [downloadedUri, setDownloadedUri] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const runCheck = useCallback(async () => {
    setPhase('checking');
    setErrorMsg(null);
    setProgress(0);
    setDownloadedUri(null);
    try {
      const ota = await checkForOtaUpdate();
      if (ota.isAvailable) {
        useUpdatePrompt.getState().setAvailable('instant', true);
        setPhase('ota-available');
        return;
      }
      const info = await checkForAppUpdate({ notifyIfAvailable: true });
      setRelease(info);
      useUpdatePrompt
        .getState()
        .setAvailable(info.hasUpdate ? info.latestVersion : null);
      setPhase(info.hasUpdate ? 'available' : 'up-to-date');
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Unable to check for updates. Check your connection.',
      );
      setPhase('error');
    }
  }, []);

  useEffect(() => {
    if (visible) {
      void runCheck();
    }
  }, [visible, runCheck]);

  const handleApplyOta = async () => {
    setPhase('ota-applying');
    setErrorMsg(null);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    const res = await fetchAndApplyOtaUpdate();
    if (!res.ok) {
      setErrorMsg(res.error ?? 'Update failed.');
      setPhase('error');
    }
  };

  const handleDownloadAndInstall = async () => {
    if (!release) return;
    const url = release.apkDownloadUrl ?? release.htmlUrl;
    setPhase('downloading');
    setProgress(0);
    setErrorMsg(null);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    const res = await downloadAndInstallApkUpdate(url, (fraction) => {
      setProgress(fraction);
    });

    if (res.localUri) setDownloadedUri(res.localUri);

    if (res.ok) {
      setPhase('installer-opened');
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } else {
      setErrorMsg(res.error ?? 'Update failed.');
      setPhase('error');
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    }
  };

  const handleReopenInstaller = async () => {
    if (!downloadedUri) return;
    const res = await launchApkInstaller(downloadedUri);
    if (!res.ok) {
      setErrorMsg(res.error ?? 'Could not open installer.');
      setPhase('error');
    }
  };

  const handleClose = async () => {
    if (phase === 'downloading') {
      await cancelApkUpdateDownload();
    }
    onClose();
  };

  const currentVersion = release?.currentVersion ?? getCurrentAppVersion();
  const sizeMb =
    release?.apkSizeBytes != null
      ? `${(release.apkSizeBytes / 1_000_000).toFixed(1)} MB`
      : null;
  const pct = Math.round(progress * 100);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={() => void handleClose()}
    >
      <View style={styles.backdrop}>
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          {phase === 'checking' || phase === 'ota-applying' ? (
            <View style={styles.body}>
              <ActivityIndicator size="small" color={colors.primary} />
              <Text style={[KIP_TYPOGRAPHY.body, { color: colors.textSecondary }]}>
                {phase === 'ota-applying' ? 'Applying update…' : 'Checking for updates…'}
              </Text>
            </View>
          ) : phase === 'up-to-date' ? (
            <View style={styles.body}>
              <Text style={[KIP_TYPOGRAPHY.title2, { color: colors.text }]}>
                Up to Date
              </Text>
              <Text
                style={[
                  KIP_TYPOGRAPHY.subhead,
                  KIP_TABULAR_NUMS,
                  { color: colors.textSecondary },
                ]}
              >
                KIP v{currentVersion} is the latest version.
              </Text>
              <View style={styles.actionsRow}>
                <TactileButton
                  label="Done"
                  variant="primary"
                  size="md"
                  onPress={() => void handleClose()}
                  style={{ flex: 1 }}
                />
              </View>
            </View>
          ) : phase === 'ota-available' ? (
            <View style={styles.body}>
              <Text style={[KIP_TYPOGRAPHY.title2, { color: colors.text }]}>
                Update Ready
              </Text>
              <Text style={[KIP_TYPOGRAPHY.subhead, { color: colors.textSecondary }]}>
                A quick update is ready and will restart KIP.
              </Text>
              <View style={styles.actionsRow}>
                <TactileButton
                  label="Later"
                  variant="secondary"
                  size="md"
                  onPress={() => void handleClose()}
                  style={{ flex: 1 }}
                />
                <TactileButton
                  label="Update"
                  variant="primary"
                  size="md"
                  onPress={() => void handleApplyOta()}
                  style={{ flex: 1 }}
                />
              </View>
            </View>
          ) : phase === 'available' && release ? (
            <View style={styles.body}>
              <Text style={[KIP_TYPOGRAPHY.title2, { color: colors.text }]}>
                Update Available
              </Text>
              <Text
                style={[
                  KIP_TYPOGRAPHY.subhead,
                  KIP_TABULAR_NUMS,
                  { color: colors.textSecondary },
                ]}
              >
                v{release.currentVersion} → v{release.latestVersion}
                {sizeMb ? ` · ${sizeMb}` : ''}
              </Text>
              <View style={styles.actionsRow}>
                <TactileButton
                  label="Later"
                  variant="secondary"
                  size="md"
                  onPress={() => void handleClose()}
                  style={{ flex: 1 }}
                />
                <TactileButton
                  label="Update"
                  variant="primary"
                  size="md"
                  onPress={() => void handleDownloadAndInstall()}
                  style={{ flex: 1 }}
                />
              </View>
            </View>
          ) : phase === 'downloading' ? (
            <View style={styles.body}>
              <Text style={[KIP_TYPOGRAPHY.title2, { color: colors.text }]}>
                Downloading…
              </Text>
              <Text
                style={[
                  KIP_TYPOGRAPHY.subhead,
                  KIP_TABULAR_NUMS,
                  { color: colors.primary },
                ]}
              >
                {pct}%
              </Text>
              <View
                style={[
                  styles.progressTrack,
                  { backgroundColor: colors.surfaceContainerHigh },
                ]}
              >
                <View
                  style={[
                    styles.progressFill,
                    { backgroundColor: colors.primary, width: `${pct}%` },
                  ]}
                />
              </View>
              <View style={styles.actionsRow}>
                <TactileButton
                  label="Cancel"
                  variant="secondary"
                  size="md"
                  onPress={() => void handleClose()}
                  style={{ flex: 1 }}
                />
              </View>
            </View>
          ) : phase === 'installer-opened' ? (
            <View style={styles.body}>
              <Text style={[KIP_TYPOGRAPHY.title2, { color: colors.text }]}>
                Confirm Install
              </Text>
              <Text style={[KIP_TYPOGRAPHY.subhead, { color: colors.textSecondary }]}>
                Tap Update in Android&apos;s installer to finish and restart KIP.
              </Text>
              <View style={styles.actionsRow}>
                {downloadedUri ? (
                  <TactileButton
                    label="Open Installer"
                    variant="secondary"
                    size="md"
                    onPress={() => void handleReopenInstaller()}
                    style={{ flex: 1 }}
                  />
                ) : null}
                <TactileButton
                  label="Done"
                  variant="primary"
                  size="md"
                  onPress={() => void handleClose()}
                  style={{ flex: 1 }}
                />
              </View>
            </View>
          ) : (
            <View style={styles.body}>
              <Text style={[KIP_TYPOGRAPHY.title2, { color: colors.text }]}>
                Update Failed
              </Text>
              <Text style={[KIP_TYPOGRAPHY.subhead, { color: colors.accent }]}>
                {errorMsg ?? 'Something went wrong.'}
              </Text>
              <View style={styles.actionsRow}>
                <TactileButton
                  label="Close"
                  variant="secondary"
                  size="md"
                  onPress={() => void handleClose()}
                  style={{ flex: 1 }}
                />
                <TactileButton
                  label="Retry"
                  variant="primary"
                  size="md"
                  onPress={() =>
                    downloadedUri
                      ? void handleReopenInstaller()
                      : void runCheck()
                  }
                  style={{ flex: 1 }}
                />
              </View>
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: KIP_SPACING.xl,
  },
  card: {
    width: '100%',
    maxWidth: 340,
    borderRadius: KIP_RADII.lg,
    borderWidth: 1,
    padding: KIP_SPACING.lg,
  },
  body: {
    gap: KIP_SPACING.sm,
  },
  progressTrack: {
    width: '100%',
    height: 6,
    borderRadius: KIP_RADII.pill,
    overflow: 'hidden',
    marginTop: 4,
  },
  progressFill: {
    height: '100%',
    borderRadius: KIP_RADII.pill,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: KIP_SPACING.sm,
    marginTop: KIP_SPACING.sm,
  },
});
