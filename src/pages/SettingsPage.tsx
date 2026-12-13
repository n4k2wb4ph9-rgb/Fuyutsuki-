import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAppState, type SettingsTab } from '../context/AppStateContext';
import { SettingsScreen } from '../components/SettingsModal';
import { resolveInitialSettingsTab } from '../utils/authFlow';

export function SettingsPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { closeSettings, isAuthenticated } = useAppState();

  const paramTab = searchParams.get('tab') as SettingsTab | null;
  const [tab, setTab] = useState<SettingsTab>(() =>
    resolveInitialSettingsTab(paramTab, isAuthenticated)
  );

  useEffect(() => {
    closeSettings();
  }, [closeSettings]);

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
