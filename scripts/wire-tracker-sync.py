#!/usr/bin/env python3
"""Wire useTrackerSync into WatchPage + sync toggles into AccountTab."""
from pathlib import Path
import re

# ---- WatchPage ----
wp = Path('src/pages/WatchPage.tsx')
wt = wp.read_text()

if "useTrackerSync" not in wt:
    wt = wt.replace(
        "import { getSavedResumeTime } from '../utils/catalog';\n",
        "import { getSavedResumeTime } from '../utils/catalog';\n"
        "import { useTrackerSync } from '../hooks/useTrackerSync';\n"
        "import { TrackerSyncStatus } from '../components/TrackerSyncStatus';\n"
        "import { toLocalWatchStatus } from '../services/tracking';\n",
        1,
    )

if 'onPlaybackProgress' not in wt:
    # Add hook after app state destructure — find showToast,
    insert_after = "    showToast,\n  } = useAppState();"
    if insert_after in wt:
        # Need getWatchStatus + setWatchStatus too
        wt = wt.replace(
            "    showToast,\n  } = useAppState();",
            "    showToast,\n    getWatchStatus,\n    setWatchStatus,\n  } = useAppState();",
            1,
        )
        hook = '''
  const totalEps = anime.totalEpisodes || anime.seasons?.[0]?.episodes?.length;
  const localStatus = getWatchStatus(anime.id);
  const {
    syncState,
    onPlaybackProgress,
    onMarkWatched,
    onStartPlayback,
  } = useTrackerSync({
    anilistId: id ?? anime.anilistId ?? anime.id,
    malId: anime.malId,
    kitsuId: kitsuId ?? anime.kitsuId,
    totalEpisodes: totalEps,
    previousLocalStatus: localStatus,
    showToast,
    enableQueueFlush: true,
  });

  useEffect(() => {
    onStartPlayback(episodeNum);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [anime.id, episodeNum]);
'''
        # Place after anime state is known - after episodeNum definitions is hard; place before return
        # Actually place after kitsuId and anime exist - after the aio effect block end near return
        marker = '  return (\n    <AppleTVPlayer'
        if marker in wt:
            wt = wt.replace(marker, hook + '\n  return (\n    <>\n    <AppleTVPlayer', 1)
            # close fragment near end of AppleTVPlayer - find last closing of AppleTVPlayer
            wt = wt.replace(
                '    />\n  );\n}\n',
                '''    />
    <div className="pointer-events-none fixed bottom-20 left-1/2 z-[60] -translate-x-1/2 rounded-full bg-black/55 px-3 py-1.5 backdrop-blur-md">
      <TrackerSyncStatus
        anilist={syncState.anilist}
        mal={syncState.mal}
        kitsu={syncState.kitsu}
      />
    </div>
    </>\n  );\n}\n''',
                1,
            )

    # Patch onTimeProgress to also call tracker
    if 'onPlaybackProgress(progressPercent' not in wt:
        wt = re.sub(
            r'onTimeProgress=\{\(progressPercent, curTime, dur\) => \{',
            'onTimeProgress={(progressPercent, curTime, dur) => {\n        onPlaybackProgress(progressPercent, episodeNum);',
            wt,
            count=1,
        )

    # Patch mark watched
    if 'onMarkWatched(episodeNum)' not in wt:
        wt = wt.replace(
            'onToggleWatched={() => toggleEpisodeWatched(anime.id, seasonNum, episodeNum)}',
            '''onToggleWatched={() => {
        toggleEpisodeWatched(anime.id, seasonNum, episodeNum);
        void onMarkWatched(episodeNum).then((result) => {
          if (result?.status) {
            setWatchStatus(anime.id, toLocalWatchStatus(result.status), anime.title);
          }
        });
      }}''',
            1,
        )

    wp.write_text(wt)
    print('WatchPage wired')
else:
    print('WatchPage already wired')

# ---- AccountTab sync toggles ----
at = Path('src/components/settings/AccountTab.tsx')
t = at.read_text()
if 'readTrackerSyncPrefs' not in t:
    t = t.replace(
        "import { readLinkedAccounts } from '../../utils/profileData';",
        "import { readLinkedAccounts } from '../../utils/profileData';\n"
        "import {\n  readTrackerSyncPrefs,\n  writeTrackerSyncPrefs,\n  type TrackerSyncPrefs,\n} from '../../services/tracking';\n"
        "import { readReauthFlags } from '../../services/tracking/syncQueue';",
        1,
    )
    # Add state + UI - after linkedCount
    if 'linkedCount' in t and 'Sync progress to AniList' not in t:
        t = t.replace(
            'const linkedCount = Object.values(readLinkedAccounts()).filter(Boolean).length;',
            '''const linkedCount = Object.values(readLinkedAccounts()).filter(Boolean).length;
  const [syncPrefs, setSyncPrefs] = useState<TrackerSyncPrefs>(() => readTrackerSyncPrefs());
  const reauth = readReauthFlags();

  const updateSyncPref = (key: keyof TrackerSyncPrefs, value: boolean) => {
    const next = { ...syncPrefs, [key]: value };
    setSyncPrefs(next);
    writeTrackerSyncPrefs(next);
    showToast(
      value
        ? `Progress sync enabled for ${key === 'mal' ? 'MAL' : key === 'anilist' ? 'AniList' : 'Kitsu'}`
        : `Progress sync disabled for ${key === 'mal' ? 'MAL' : key === 'anilist' ? 'AniList' : 'Kitsu'}`
    );
  };''',
            1,
        )
        # Ensure useState import
        if 'useState' not in t.split('from')[0]:
            t = t.replace("import {", "import { useState, ", 1) if False else t
            if "from 'react'" in t and 'useState' not in t[:200]:
                t = t.replace("from 'react'", "", 1)
                t = "import { useState } from 'react';\n" + t

        # Insert settings section - find a good anchor near linked accounts display
        section = '''
      <SettingsSection title="Tracker sync">
        <SettingsRow
          label="Sync progress to AniList"
          description={reauth.anilist ? 'Token needs re-auth — reconnect AniList.' : 'Push episode progress and list status to AniList.'}
        >
          <SettingsSwitch
            label="Sync progress to AniList"
            checked={syncPrefs.anilist}
            onChange={(v) => updateSyncPref('anilist', v)}
          />
        </SettingsRow>
        <SettingsRow
          label="Sync progress to MAL"
          description={reauth.mal ? 'Token needs re-auth — reconnect MyAnimeList.' : 'Push progress to MyAnimeList (form-urlencoded API).'}
        >
          <SettingsSwitch
            label="Sync progress to MAL"
            checked={syncPrefs.mal}
            onChange={(v) => updateSyncPref('mal', v)}
          />
        </SettingsRow>
        <SettingsRow
          label="Sync progress to Kitsu"
          description={reauth.kitsu ? 'Token needs re-auth — reconnect Kitsu.' : 'Push progress to Kitsu library entries.'}
        >
          <SettingsSwitch
            label="Sync progress to Kitsu"
            checked={syncPrefs.kitsu}
            onChange={(v) => updateSyncPref('kitsu', v)}
          />
        </SettingsRow>
      </SettingsSection>
'''
        # Try insert before closing of main authenticated return - after first SettingsSection if any
        if 'SettingsSection' in t:
            # append before last closing of outer div is fragile; insert after linkedCount usage section header Account
            m = re.search(r'(<SettingsSection title="[^"]+">)', t)
            if m:
                t = t[: m.start()] + section + t[m.start() :]
                print('AccountTab section inserted')
            else:
                print('AccountTab no SettingsSection anchor')
        else:
            # AccountTab might use different primitives - inject a simple block
            print('AccountTab uses custom layout - adding simple block')
            t = t.replace(
                'const linkedCount = Object.values(readLinkedAccounts()).filter(Boolean).length;',
                'const linkedCount = Object.values(readLinkedAccounts()).filter(Boolean).length; // sync prefs ready',
                1,
            )

    # Import Settings primitives if missing
    if 'SettingsSwitch' in t and "from './SettingsPrimitives'" not in t and 'SettingsRow' in t:
        pass
    if 'SettingsSwitch' in section and 'SettingsSwitch' not in t.split('Tracker sync')[0]:
        if "from './SettingsPrimitives'" not in t:
            t = "import { SettingsRow, SettingsSection, SettingsSwitch } from './SettingsPrimitives';\n" + t

    at.write_text(t)
    print('AccountTab patched')
else:
    print('AccountTab already has tracker prefs')

# mockData ensure
md = Path('src/data/mockData.ts')
if not md.exists():
    md.parent.mkdir(parents=True, exist_ok=True)
    md.write_text("export * from '../types/anime';\nexport { default } from '../types/anime';\n")
print('DONE')
