import { useAppState } from '../../context/AppStateContext';
import type { EpisodeReminderTiming } from '../../utils/settingsData';
import {
  SettingsActionButton,
  SettingsRow,
  SettingsSection,
  SettingsSelect,
  SettingsSwitch,
} from './SettingsPrimitives';

const READ_NOTIFICATIONS_STORAGE_KEY = 'fuyutsuki_read_notifications_v1';

export function NotificationsTab() {
  const {
    settings,
    updateSettings,
    followingIds,
    libraryIds,
    catalogMap,
    trendingAnime,
    playUiFeedbackSound,
    showToast,
  } = useAppState();

  const markAllRead = () => {
    playUiFeedbackSound();
    const trackedIds = Array.from(new Set([...followingIds, ...libraryIds]));
    const readIds = new Set<string>();
    try {
      const raw = localStorage.getItem(READ_NOTIFICATIONS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          parsed.forEach((id) => readIds.add(String(id)));
        }
      }
    } catch {
      // ignore
    }

    for (const id of trackedIds) {
      const entry = catalogMap[id] || trendingAnime.find((a) => a.id === id);
      if (entry?.status === 'RELEASING') {
        readIds.add(`episode-airing-${entry.id}`);
      }
    }

    try {
      localStorage.setItem(
        READ_NOTIFICATIONS_STORAGE_KEY,
        JSON.stringify(Array.from(readIds))
      );
      window.dispatchEvent(new Event('fuyutsuki-notifications-updated'));
    } catch {
      // ignore
    }
    showToast('Marked all notifications as read');
  };

  const clearNotificationState = () => {
    playUiFeedbackSound();
    markAllRead();
    showToast('Cleared unread notification badges');
  };

  return (
    <div className="space-y-6">
      <h2 className="text-2xl font-bold tracking-tight text-white">
        Notifications
      </h2>

      <SettingsSection title="Alerts">
        <SettingsRow
          label="New episodes for followed shows"
          description="Get notified when a new episode airs for shows you follow."
        >
          <SettingsSwitch
            label="New episodes for followed shows"
            checked={settings.notifyNewEpisodes}
            onChange={(notifyNewEpisodes) =>
              updateSettings({ notifyNewEpisodes })
            }
          />
        </SettingsRow>

        <SettingsRow
          label="Replies, likes, mentions"
          description="Activity from other people in comments and community threads."
        >
          <SettingsSwitch
            label="Replies, likes, mentions"
            checked={settings.notifySocial}
            onChange={(notifySocial) => updateSettings({ notifySocial })}
          />
        </SettingsRow>

        <SettingsRow
          label="App & feature updates"
          description="Announcements and new Fuyutsuki release notes."
        >
          <SettingsSwitch
            label="App & feature updates"
            checked={settings.notifyAppUpdates}
            onChange={(notifyAppUpdates) =>
              updateSettings({ notifyAppUpdates })
            }
          />
        </SettingsRow>
      </SettingsSection>

      <SettingsSection title="Timing">
        <SettingsRow
          label="Episode reminder timing"
          description="Choose when airing alerts appear before an episode drops."
        >
          <SettingsSelect<EpisodeReminderTiming>
            label="Episode reminder timing"
            value={settings.episodeReminderTiming}
            options={[
              { value: 'air-time', label: 'At air time' },
              { value: '15m', label: '15 min before' },
              { value: '1h', label: '1 hour before' },
              { value: 'off', label: 'Off' },
            ]}
            onChange={(episodeReminderTiming) =>
              updateSettings({ episodeReminderTiming })
            }
          />
        </SettingsRow>
      </SettingsSection>

      <SettingsSection title="Inbox">
        <SettingsRow
          label="Mark all read"
          description="Clear the unread indicator dot across your header and drawer."
        >
          <SettingsActionButton onClick={markAllRead}>
            Mark all read
          </SettingsActionButton>
        </SettingsRow>

        <SettingsRow
          label="Clear notifications"
          description="Dismiss all current notification alerts on this device."
        >
          <SettingsActionButton
            variant="destructive"
            onClick={clearNotificationState}
          >
            Clear
          </SettingsActionButton>
        </SettingsRow>
      </SettingsSection>
    </div>
  );
}
