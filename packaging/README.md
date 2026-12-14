# OneTox Enterprise Windows Packaging Guide

`packaging/electron-builder.enterprise.cjs` wraps `config/electron-builder.config.cjs` for internal Windows `hard-slim` desktop builds while keeping upstream packaging config untouched on `main`.

## Brand & Config Customization

- **Windows Icon**: Place your custom `.ico` file at `packaging/assets/icon.ico` or set `ONETOX_WIN_ICON=C:\path\to\icon.ico`. If absent, the build falls back to `resources/build/icon.ico`.
- **Bundled Enterprise Config**: Copy `examples/enterprise-config.example.json` to `packaging/enterprise-config.json` (or set `ONETOX_ENTERPRISE_CONFIG`). When present at build time, it is copied into packaged `resources/enterprise-config.json`.
- **Brand Environment Variables**:
  - `ONETOX_APP_NAME` (default: `OneTox`)
  - `ONETOX_APP_ID` (default: `com.guxianglab.onetox`)
  - `ONETOX_PROTOCOL_SCHEME` (default: `onetox`)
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
