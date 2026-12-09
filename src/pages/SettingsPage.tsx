import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAppState, type SettingsTab } from '../context/AppStateContext';
import { SettingsScreen } from '../components/SettingsModal';

const VALID_TABS: SettingsTab[] = [
  'account',
  'appearance',
  'playback',
  'subtitles',
  'preferences',
];

export function SettingsPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { closeSettings } = useAppState();

  const paramTab = searchParams.get('tab') as SettingsTab | null;
  const initialTab: SettingsTab =
    paramTab && VALID_TABS.includes(paramTab) ? paramTab : 'account';
  const [tab, setTab] = useState<SettingsTab>(initialTab);

  useEffect(() => {
    closeSettings();
  }, [closeSettings]);

  useEffect(() => {
    if (paramTab && VALID_TABS.includes(paramTab) && paramTab !== tab) {
      setTab(paramTab);
    }
  }, [paramTab, tab]);

  const handleTabChange = (next: SettingsTab) => {
    setTab(next);
    setSearchParams({ tab: next }, { replace: true });
  };

  return (
    <SettingsScreen
      activeTab={tab}
      onTabChange={handleTabChange}
      onClose={() => navigate('/')}
    />
  );
}
