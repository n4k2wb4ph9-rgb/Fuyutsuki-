# Apply AniSkip to the player (one command)

From the repo root on your Mac/PC or in a Codespace:

```bash
curl -sL https://raw.githubusercontent.com/n4k2wb4ph9-rgb/Fuyutsuki-/main/aniskip-player.patch | patch -p1
git add src/components/AppleTVPlayer.tsx
git commit -m "feat(aniskip): wire auto-skip into AppleTVPlayer"
git push
```

Then redeploy on Render and test an episode with **Settings → Auto skip intro** turned on.
