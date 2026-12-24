# Yanmaga Canvas Copier

A lightweight Tampermonkey userscript for copying and saving manga pages from the Yanmaga Web reader in their original resolution.

[![Install Script](https://img.shields.io/badge/Tampermonkey-Install%20Script-2ea44f?style=for-the-badge&logo=tampermonkey&logoColor=white)](https://github.com/shut56/yanmaga-canvas-copier/releases/latest/download/script.user.js)

## Features

- **Save mode** — save manga pages as PNG files directly to a selected local directory.
- **Copy mode** — copy individual pages or full spreads to the clipboard.
- **Spread / Split** — save double-page spreads as a single image or as separate pages.
- **Auto Save** — automatically save pages and advance through the chapter.
- **Chapter navigation** — optionally continue to the next freely accessible chapter.
- **File organization** — automatically create chapter directories and preserve original page numbering.
- **Automatic updates** — receive new versions through Tampermonkey.

## Requirements

- Google Chrome or a compatible Chromium-based browser.
- [Tampermonkey](https://www.tampermonkey.net/).

## Installation

1. Install the Tampermonkey browser extension.
2. [Install the latest version of the userscript](https://github.com/shut56/yanmaga-canvas-copier/releases/latest/download/script.user.js).
3. Confirm the installation in Tampermonkey.

## Usage

Open any accessible manga chapter on [Yanmaga Web](https://yanmaga.jp/). The control panel will appear inside the reader.

### Save mode

1. Select **Spread** or **Split**.
2. Select a local save directory.
3. Click **Save current page(s)** to save the currently displayed pages, or **Start Auto Save** to process the chapter automatically.

Enable **Continue to next chapter** to automatically proceed through freely accessible chapters.

Press **Shift + ↓** to save the currently displayed pages using a keyboard shortcut.

### Copy mode

Switch to the **Copy** tab and select the desired page or spread to copy it to the clipboard.

## Limitations

The script is designed exclusively for Yanmaga Web. It does not unlock paid chapters or grant access to restricted content.

Only save content you are authorized to download.

## License

[CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/).

Based on the original Universal Manga Canvas Copier by Komica.