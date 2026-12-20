# OneTox Enterprise Windows Packaging Guide

`packaging/electron-builder.enterprise.cjs` wraps `config/electron-builder.config.cjs` for internal Windows `hard-slim` desktop builds while keeping upstream packaging config untouched on `main`.

## Brand & Config Customization

- **Windows Icon**: Place your custom `.ico` file at `packaging/assets/icon.ico` or set `ONETOX_WIN_ICON=C:\path\to\icon.ico`. If absent, the build falls back to `resources/build/icon.ico`.
- **Bundled Enterprise Config**: Copy `examples/enterprise-config.example.json` to `packaging/enterprise-config.json` (or set `ONETOX_ENTERPRISE_CONFIG`). When present at build time, it is copied into packaged `resources/enterprise-config.json`.
- **Brand Environment Variables**:
  - `ONETOX_APP_NAME` (default: `OneTox`)
  - `ONETOX_APP_ID` (default: `com.guxianglab.onetox`)
  - `ONETOX_PROTOCOL_SCHEME` (default: `onetox`)
  - `ONETOX_USER_DATA_DIR_NAME` (default: `onetox`) — **do not customize for intranet deployments**: the bots root resolves to `~/.onetox/bots` only for the standard data folders, so a customized data-dir name keeps bots out of `~/.onetox/bots`.
- **User data folder changed with the rename**: the OneTox rename moved the intranet user data folder from `%APPDATA%\orca` (pre-rename `orca` package, build a70abf015f) to `%APPDATA%\onetox`. Data the pre-rename package wrote under its data folder is not read by this build — plan the package swap accordingly (bots kept under `~/.onetox/bots` are unaffected).
- **Code Signing**: Upstream SignPath signing is stripped by default (`publish: null`, `verifyUpdateCodeSignature: false`). Set `ONETOX_WIN_SIGN_PUBLISHER` to apply your internal certificate publisher name.

## Build Windows Installer (NSIS)

Run on a Windows build host (or cross-build environment with Windows native artifacts):

```powershell
pnpm run build:cli
pnpm run build:electron-vite
pnpm run ensure:electron-runtime
pnpm exec electron-builder --config packaging/electron-builder.enterprise.cjs --win
```

Output installer name format: `<ProductName>-Setup-<Version>-<Arch>.exe`.

## Publish Intranet Updates

The owner decided on 2026-12-14 that enterprise builds keep self-update from a plain intranet
HTTP directory: it holds the installer(s), the electron-updater manifest, and nothing else. The
app reads the directory address from `ONETOX_UPDATE_FEED_URL` (or `updateFeedUrl` in the bundled
`enterprise-config.json`) and never contacts any public endpoint; with no address configured, the
app's Check for Updates entry only says no source is configured and makes no request.

One packaging run produces the two files a feed directory needs:

- the installer (for example `OneTox-windows-setup.exe`; the enterprise wrapper names it
  `<ProductName>-Setup-<Version>-<Arch>.exe`)
- `latest.yml` next to it, which electron-builder writes with that installer's exact file name
  and SHA-512.

To publish version N+1:

1. Copy `latest.yml`, the installer, and the installer's `.blockmap` (differential downloads use
   it) from the packaging output into the feed directory. Keep the file names **exactly** as
   electron-builder wrote them: `latest.yml`'s `path` field names the installer, and the updater
   downloads `<feed URL>/<path>`. **Delivering an installer renamed by commit (for example
   `OneTox-windows-setup-aecd7451f1.exe`) is fine for hand-off, but the publish directory itself
   must keep the manifest's name** (`OneTox-windows-setup.exe`), or the updater will request a
   missing file.
2. Overwrite the previous version's files. Do not keep two `latest.yml` versions: the manifest
   is the single source of truth for "what is latest".
3. Serve the directory over plain HTTP(S) with a static file server. No WebDAV or API is needed;
   the updater only does GETs (including range requests for differential downloads) and reads
   `<feed URL>/latest.yml`.

Risk note (unsigned installers): `app-update.yml` as packaged carries no `publisherName`, so
electron-updater performs no Authenticode signature check and installs unsigned installers. The
integrity guarantee is the SHA-512 in `latest.yml` — but anyone who can write to the feed
directory (or intercept plain HTTP) can replace both the manifest and the installer, re-signing
nothing. Keep the directory writeable only by the publishing service, prefer HTTPS or an
authenticated file share, and publish through a controlled process.

Related configuration knobs: `ONETOX_UPDATE_FEED_URL` (the feed address),
`ONETOX_SELF_UPDATE_STARTUP_CHECK=1` (non-interactive check at startup: check, download, quit
and install — used by the intranet update e2e and hands-off deployments).
