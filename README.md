<img src="assets/relay.svg" width="72" alt="Relay logo">

# Relay

A desktop canvas for coordinating AI coding agents. Give each chat a job, connect the steps, and review the results in one workspace.

[Download the latest Windows release](https://github.com/DesyncT/relay/releases/latest)

## Get started

1. Download the Windows x64 installer from GitHub Releases and install Relay.
2. Open **Settings > Connections**. Install the Claude Code or Codex CLI if needed, then select **Sign in**. Authentication runs through the provider's CLI in a terminal; you do not enter your provider password into Relay. Installing a CLI through npm requires Node.js and npm.
3. Open a project folder and create a chat. Choose the provider, model, and effort, then describe the task.
4. Add more chats and connect their handles to create a workflow.

Existing CLI sign-ins can be used. Enable or disable providers in Connections. Antigravity can also be used when its command is configured and installed.

## Build a workflow

- **Chats:** separate conversations with their own jobs, provider choices, and saved history.
- **Arrows:** forward completed answers to another step. Add conditions, prompts, joins, repeat limits, or delays when the flow needs them.
- **Skill cards:** attach instructions to the chats that must follow them.
- **Input cards:** collect missing information requested by agents on the canvas. Fill in the fields and send the answers back to the requesting chat. Questions wait for your input rather than moving forward as finished work.
- **Outputs:** collect final answers for review. Pick cards provide a human choice between steps.
- **Frames and selections:** group, move, and copy a flow, including its internal connections, into another project.
- **Files, Changes, and Terminal:** inspect project files, changes, and commands alongside the chats.

Right-click empty canvas to add components. Every card has a fullscreen button; press Escape to return.

## Canvas controls

| Action | Control |
| --- | --- |
| Pan | Drag empty canvas; Space + drag or middle-drag also works |
| Select an area | Ctrl + drag; add Shift to keep the current selection |
| Add/remove a selected item | Ctrl/Shift + click |
| Select everything | Ctrl + A |
| Copy/paste a flow | Ctrl + C / Ctrl + V outside text fields |
| Zoom the canvas | Ctrl + wheel, Ctrl + plus/equal, or Ctrl + minus |
| Reset canvas zoom | Ctrl + 0 |
| Undo/redo canvas changes | Ctrl + Z / Ctrl + Shift + Z |
| Exit fullscreen | Escape |

Canvas zoom leaves the sidebar and application controls at their normal size. Copied chats start idle with their configuration; their conversation history is not copied. A copied Input card starts empty.

## Memory and token use

Relay continues native CLI conversations where supported. Current jobs, skills, and routing instructions are versioned in local context files; large inventories and Vault listings are read when needed instead of being pasted into every prompt. Fresh conversations receive bounded recent context and can retrieve earlier messages from the preserved history.

The **Vault** stores project notes, files, images, folders, and archived factory history. Agents can look up relevant items through its index. Artifact paths and concise handoffs help avoid copying the same content between steps.

These features reduce repeated prompt content; actual usage still depends on the provider, model, task, and accumulated CLI context. Token totals include input, output, cached context, and repeated processing. They are not a measure of the project folder's size.

## Settings and Discord

Settings includes provider connections, defaults for new chats, canvas controls, rules, skills, appearance, and Discord presence.

Discord presence is enabled by default and uses Relay artwork. You can turn it off, hide project names, or choose which metrics to display. The agent count describes the active canvas; the token metric describes the selected chat's recorded usage.

## Updates

Installed copies check GitHub for newer stable releases at startup and every 30 minutes. Available updates download in the background. **Settings > General > Updates** shows progress and offers **Restart and install** after the download. Relay saves chat state before that explicit restart. If the save fails, installation must stop.

Development checkouts do not install updates over their source files. Development data uses a separate profile from installed copies.

## Run from source

With Node.js, npm, and Git installed:

```sh
git clone https://github.com/DesyncT/relay.git
cd relay
npm ci
npm start
```

The canvas is the default interface. Runtime components use the existing Electron backend; a React build is not required to launch it.

## Build and release

```sh
npm run dist
```

This produces the Windows x64 NSIS installer, its blockmap, and `latest.yml`, then verifies the packaged files and installer checksum. Local backups, private application data, development checks, and the previous renderer are excluded from the installer.

Upload the installer, matching blockmap, and `latest.yml` together to a GitHub Release with the matching version tag. `npm run release` can upload a draft using your own GitHub credential. Review the draft before publishing. See [the release guide](docs/releasing.md).

Builds are unsigned unless code-signing credentials are configured. The first installation of this edition is manual; subsequent installed releases use the updater.

## Verification

Reviewers and testers run `npm test`. Developers use focused checks for the code they change. Release verification also includes:

```sh
node test-updater.js
node test-update-save-failure.js
node test-token-efficiency.js
node test-prompt-literal-headings.js
node test-prompt-context-metadata.js
node demo-ui/check-connections.js
node demo-ui/check-updates.js
node test-package.js
node test-release-smoke.js
```

The packaged smoke check uses an isolated profile, makes no paid AI calls, and does not install an update. A real release-to-release installation and restoration check is a separate release verification step.

## License

MIT. See [LICENSE](LICENSE).
