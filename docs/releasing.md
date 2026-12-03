# Releasing the canvas edition

The default interface is `demo-ui/index.html`. Both development and installed builds use it.

1. Set a new version above the latest published release in package.json and the root records in package-lock.json. This candidate is 0.1.95; the previous published release was 0.1.94 when prepared.
2. Install the locked dependencies with `npm ci` on Windows. Run the required review/test checks. Developers use focused checks; reviewers/testers own `npm test`.
3. Run `npm run dist`. This builds the x64 NSIS installer and validates the packaged runtime sources and updater metadata. Local backups, test files, screenshots, development folders and private app data are excluded.
4. Review the installer locally. It is unsigned unless signing credentials are provided to electron-builder.
5. Create a GitHub Release in DesyncT/relay with the matching tag (for example v0.1.95). Upload all three files from dist together: Relay-Setup-0.1.95.exe, Relay-Setup-0.1.95.exe.blockmap, and latest.yml. Keep it a draft until reviewed; publish as a normal release when ready. Do not upload only source code or only the installer.

Alternatively `npm run release` builds and uploads a draft using your own GH_TOKEN/GITHUB_TOKEN environment credential. No credential belongs in the source or installer. This command publishes draft assets and is not run during local preparation.

Installed copies check GitHub for newer stable releases at startup and every 30 minutes. Available updates download in the background. Settings > General > Updates shows progress and offers Restart and install after the download. Relay saves chat state before the explicit restart. An unrelated app quit does not silently install an update. Development copies never self-install over source.

The first installation of this edition is manual; a source checkout cannot update itself through the NSIS updater. A real release-to-release upgrade can only be verified once a newer release and its matching manifest are published.
