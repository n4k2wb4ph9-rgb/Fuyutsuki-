export interface AppNotificationItem {
  id: string;
  title: string;
  body: string;
  createdAt: number;
  read: boolean;
  link: string;
  type: 'episode' | 'system';
}

const NOW = Date.now();

export const SEED_NOTIFICATIONS: AppNotificationItem[] = [
  {
    id: 'notif-1',
    title: 'New Episode Available',
    body: 'Solo Leveling Episode 13 is ready to stream in Dolby Vision.',
    createdAt: NOW - 60_000 * 22,
    read: false,
    link: '/watch/solo-leveling?s=1&e=13',
    type: 'episode',
  },
  {
    id: 'notif-3',
    title: 'Simulcast Reminder',
    body: 'Check today’s airing schedule for upcoming episodes.',
    createdAt: NOW - 3600_000 * 8,
    read: true,
    link: '/schedule',
    type: 'system',
  },
];
