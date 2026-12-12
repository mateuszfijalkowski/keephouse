# The kitchen panel on an old tablet

Keephouse's panel (`/panel`) was built for an old Android tablet that would otherwise sit in a drawer: a Huawei
MediaPad T5 (Android 8, EMUI 8, 1920x1200). Any tablet with a recent Chrome should do.

## Installing the panel as an app

1. Open Chrome on the tablet, go to `https://<your-app>/panel` and sign in once.
2. Use **⋮ → Add to home screen → Install** (not "Create shortcut").

The panel then opens full screen and locked to landscape (`public/panel.webmanifest`).

Both manifests are linked with `crossorigin="use-credentials"`. Without it, Chrome fetches them without the Access
cookie, gets the login page instead, and can only make a plain bookmark that opens with the browser bar.
`design/installability.mjs` asks Chrome on the tablet (over `adb forward`) why a page isn't installable.

While the panel is open it keeps the screen on with the Wake Lock API. From 22:30 to 7:00 it shows a dark night screen,
and a tap brings the full panel back, dimmed, for two minutes. Keep the tablet on its charger.

## Debloating it (optional)

Old tablets come with a lot of preinstalled software that wakes up, phones home and slows everything down. The scripts in
`tablet/tools/` disable packages over `adb` without uninstalling anything, so every step can be undone:

```powershell
# Save the state first (git-ignored): installed packages and settings
New-Item -ItemType Directory -Force tablet/backup | Out-Null
adb shell pm list packages -f > tablet/backup/packages-all.txt

# Disable packages one at a time, verifying each. Core Android, Google Play and what the system needs to boot,
# charge, pair and type are protected and skipped.
./tablet/tools/disable.ps1 -Packages com.example.bloat1, com.example.bloat2

# Undo everything (or only some packages with -Only)
./tablet/tools/restore.ps1

# A screenshot from the tablet into tablet/shots/
./tablet/tools/shot.ps1 -Name home
```

With several devices connected, set `ANDROID_SERIAL` (or pass `-Serial`).

A note on security: an old tablet usually stopped getting security patches years ago. Use it as a kitchen panel, not
as a device for banking or your main mailbox.
