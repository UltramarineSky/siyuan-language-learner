# Language Learner

A multi-language learning plugin for SiYuan Note — read foreign texts, auto-detect words, mark proficiency levels, look up dictionaries, and review with spaced repetition.

## Features

- **Immersive Reading**: Paste foreign text or import documents; words are auto-colored by proficiency level
- **Multi-language Support**: Built-in Japanese (MeCab morphological analysis), Chinese (segmentation), and generic parser for space-delimited languages
- **Term Management**: 8-level proficiency marking (Unknown → Learning 1-5 → Well Known / Ignored), with bulk operations
- **Dictionary Integration**: Iframe-embedded online dictionaries + AI dictionary (LLM-powered definitions), fully configurable
- **Book Management**: Paginated reading for long texts, with direct import from SiYuan documents
- **FSRS Review**: Flashcard review system based on the Free Spaced Repetition Scheduler algorithm
- **TTS Read-aloud**: Web Speech API pronunciation support in reading and review modes
- **Data Management**: CSV import/export (Lute-compatible format), full backup/restore, Anki export
- **Learning Statistics**: Vocabulary overview, daily learning curve, language distribution, review forecast, streak tracking
- **SiYuan Integration**: Document word highlighting, right-click word lookup, document scanning

## Installation

Extract `package.zip` to `data/plugins/siyuan-language-learner/` in your SiYuan workspace directory, then restart SiYuan.

Requires SiYuan >= 3.2.1.

## Quick Start

### 1. Configure Languages

Before first use, go to plugin settings (click the top bar icon → Settings, or `Settings → Plugins → Language Learner`). Check the "Language" section to confirm or add the language you want to study.

The plugin comes with preset configurations for common languages (English, Japanese, Chinese, etc.), so manual setup is usually unnecessary.

### 2. Start Reading

Open the Learning Center via:

- Click the Language Learner icon in the top bar (right side)
- Use the shortcut `Shift+Ctrl+L` (macOS: `Shift+Cmd+L`)
- Search "Open Learning Center" in the command palette

Paste foreign text in the input area, select the target language, and click "Start Reading". Words are automatically colored by proficiency:

| Color | Meaning |
|-------|---------|
| Light blue | Unknown (first encounter) |
| Red tones | Learning 1 (just started) |
| Orange tones | Learning 2 |
| Yellow tones | Learning 3 |
| Green tones | Learning 4 |
| Blue tones | Learning 5 (nearly mastered) |
| No color | Well Known / Ignored |

### 3. Mark Terms

Click any word to open the status popup:

- Set proficiency level (keys `1`-`5` for quick setting)
- Mark as well known (`W` key) or ignored (`I` key)
- View definitions in the right-side dictionary panel

The dictionary panel supports two modes:
- **Online Dictionary**: Iframe-embedded dictionary websites
- **AI Dictionary**: LLM API calls for definitions and example sentences

### 4. Learn from SiYuan Documents

In addition to pasting text, you can work directly within SiYuan:

- **Scan document**: Right-click the document title icon → "Read with Language Learner", or use `Shift+Ctrl+S`
- **Import as book**: Right-click the document title icon → "Import as Learning Book" for automatic pagination
- **Highlight words**: Right-click the document title icon → "Highlight Unknown Words" to color-mark words in the editor
- **Word lookup**: Select text, right-click → "Look up: xxx"
- **Read blocks**: Select content blocks, click the block icon → "Read with Language Learner"

## Feature Details

### Book Management

Ideal for reading long articles or books. Access via "Book Management" in the Learning Center.

- **Create books**: Paste text manually or import from SiYuan documents
- **Paginated reading**: Long texts are automatically paginated by paragraphs
- **Reading mode**: Same interaction as regular reading — click words to mark status and view dictionary

### Vocabulary Management

Access via "Vocabulary" in the Learning Center:

- Filter by language or status
- Search term text
- Bulk operations: change status, add tags, export CSV, export to Anki, delete
- Click a term row to edit details (translation, romanization, notes, sentences, tags, etc.)

### Review System

Access via "Review" in the Learning Center for flashcard review.

- Based on the FSRS algorithm for automatic review scheduling
- Card front shows the term text; click or press Space to flip and reveal the translation
- Rating shortcuts: `1` Again, `2` Hard, `3` Good, `4` Easy
- Press `T` to read the current term aloud (requires Web Speech API support)
- Shows due count, daily review progress, and other statistics

### Learning Statistics

Access via "Stats" in the Learning Center:

- **Overview cards**: Total terms, learning, well known, consecutive study days
- **Mastery rate**: Ring chart showing the proportion of mastered terms
- **Status distribution**: Term counts by proficiency level
- **Daily curve**: New and reviewed terms per day over the past 7/14/30 days
- **Language distribution**: Term counts and learning progress by language
- **Review forecast**: Due term counts for each of the next 7 days

### Data Management

In plugin settings under "Data Management":

#### Import Terms
- CSV format supported (Lute-compatible)
- Import modes: Add + Update / Add only / Update only
- File content preview before import

#### Export Terms
- Filter by language and status
- Outputs CSV file (UTF-8 BOM encoding, Excel-compatible)

#### Backup & Restore
- Full backup as JSON (includes languages, terms, books, and pages)
- Save to SiYuan's petal directory or download locally
- Restore replaces all existing data

### Anki Export

Configure AnkiConnect in plugin settings under "Anki":

1. Ensure Anki is open with the AnkiConnect add-on installed
2. Set the AnkiConnect URL (default: `http://localhost:8765`)
3. Click "Test Connection" to verify
4. Select the target deck and card model
5. Configure field mapping (Anki fields → term data fields)

Mappable term fields: text, translation, romanization, notes, tags, aliases, image, sentences, cloze.

After configuration, use bulk select in Vocabulary to export terms to Anki.

## Keyboard Shortcuts

| Shortcut | Action | Context |
|----------|--------|---------|
| `Shift+Ctrl+L` | Open Learning Center | Global |
| `Shift+Ctrl+S` | Scan current document | Editor |
| `1` - `5` | Set term proficiency 1-5 | Reading mode |
| `W` | Mark as well known | Reading mode |
| `I` | Mark as ignored | Reading mode |
| `Space` / `Enter` | Flip flashcard | Review mode |
| `1` - `4` | Review rating (Again/Hard/Good/Easy) | Review mode |
| `T` | Read current term aloud | Review mode |

## Data Storage

The plugin uses browser IndexedDB (via Dexie.js) for all data storage. Data is stored locally in the browser.

The database contains 4 tables:
- `languages` — Language configurations
- `terms` — Term data (text, translation, status, review parameters, etc.)
- `books` — Book information
- `pages` — Book page content

It is recommended to regularly export backups via "Data Management → Backup & Restore" to prevent data loss.

## Supported Languages

The plugin supports multiple languages through its parser architecture:

| Language | Parser | Description |
|----------|--------|-------------|
| Japanese | japanese-parser | MeCab morphological analysis via kuromoji.js, with furigana support |
| Chinese | chinese-parser | Intl.Segmenter-based segmentation, zero external dependencies |
| Others | generic-parser | Space and punctuation-based tokenization, suitable for English, French, German, Spanish, etc. |

Language settings allow configuration of:
- Tokenization regex patterns
- Romanization/furigana display
- Associated dictionary configurations
- Term exclusion rules

## Development

```bash
# Install dependencies
pnpm install

# Development mode (outputs to dev directory)
pnpm run dev

# Production build (outputs to dist directory + package.zip)
pnpm run build
```

## Tech Stack

- **Frontend Framework**: Svelte 4
- **Build Tool**: Vite 5
- **Database**: Dexie.js 4 (IndexedDB)
- **Review Algorithm**: FSRS (Free Spaced Repetition Scheduler)
- **Japanese Parsing**: kuromoji.js
- **Chinese Segmentation**: Intl.Segmenter API
- **Styling**: SCSS + BEM naming
- **Language**: TypeScript (strict mode)
