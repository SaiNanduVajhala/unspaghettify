# 🍝 unspaghettify

`unspaghettify` is an open-source, privacy-first, Bring-Your-Own-Key (BYOK) command-line interface (CLI) tool designed to scan, analyze, and automatically refactor spaghetti code and logical design anti-patterns.

Unlike traditional linters that only check syntax or spacing, `unspaghettify` handles code-structure untangling, callback-hell flattening, monolithic breakdown, and semantic error correction on the fly, leaving a beautiful Markdown log report behind.

---

## 🛠️ Installation & Setup

You can run `unspaghettify` instantly without installing it globally using `npx`:

```bash
npx unspaghettify --help
```

Or install it globally:

```bash
npm install -g unspaghettify
```

### Configure Your API Endpoint
Before running the refactoring engine, set your API key and endpoint configuration. By default, `unspaghettify` targets the DeepSeek API (`https://api.deepseek.com/v1`) using `deepseek-chat`.

Create a `.env` file in your workspace directory:

```env
UNSPAGHETTIFY_API_KEY="your-api-key-here"
UNSPAGHETTIFY_API_URL="https://api.deepseek.com/v1"
UNSPAGHETTIFY_MODEL="deepseek-chat"
```

---

## 🚀 Usage

### 1. Run a Static Vibe Check & Interactive Refactor
Run a quick, 100% offline static check to calculate Spaghetti Score. If spaghetti is found, `unspaghettify` will ask interactively if you'd like to refactor it:

```bash
npx unspaghettify ./path/to/file.js
```

### 2. Auto-Refactor Code In-Place (`--fix`)
Directly execute the AI-powered refactoring pipeline, overwrite the source file in-place, and generate `unspaghettify-report.md`:

```bash
npx unspaghettify --fix ./path/to/file.js
```

### 3. Dry-Run Refactoring & Console Diff (`--dry-run`)
Preview the proposed refactored changes in a colorized line-by-line comparison diff in your terminal and generate the report *without* modifying the source file:

```bash
npx unspaghettify --dry-run ./path/to/file.js
```

### 4. Scan Folders & Globs
Run analysis sequentially across entire directories or matching extensions:

```bash
npx unspaghettify "./src/**/*.js"
```

---

## 🛡️ Safety Controls

* **Automatic `.bak` Backups (`--backup`)**  
  Write a copy of the original code to `<filename>.<ext>.bak` right before updating the file:
  ```bash
  npx unspaghettify --fix --backup ./app.js
  ```
* **Git Dirty Tree Warnings**  
  If uncommitted modifications are detected, the tool warns you and prompts for confirmation to avoid losing work. Bypass this check using the `--ignore-git` flag:
  ```bash
  npx unspaghettify --fix --ignore-git ./app.js
  ```

---

## 📋 Custom API Provider Flags
You can override your environment variables directly using flags:

```bash
npx unspaghettify --fix ./src/app.ts \
  --key "sk-..." \
  --url "https://api.openai.com/v1" \
  --model "gpt-4o-mini"
```

---

## 📄 Output: `unspaghettify-report.md`
Whenever a refactor runs, a clean Markdown log report is saved next to the target file detailing before/after code metrics and resolved issues:

```markdown
# 🍝 Unspaghettify Audit Log

**File:** `/src/auth.ts`  
**Status:** ✨ Cleaned Successfully | **Total Fixed:** 2 Anomalies

## 📊 Before vs. After Code Metrics

| Metric | Before | After | Change |
| :--- | :---: | :---: | :---: |
| **Spaghetti Score** | 154 | 24 | 🟢 -130 |
| **Vibe Rating** | Mom's Spaghetti 🛑 | Crisp & Clean 🟢 | - |
| **Total Lines** | 114 | 82 | 🟢 -32 lines |
| **Max Nesting Depth** | 7 | 2 | 🟢 -5 levels |
| **Desperation Comments** | 3 | 0 | 🟢 -3 resolved |
| **Monolithic Functions** | 1 | 0 | 🟢 -1 resolved |

---

## 🛠️ Refactored Anomalies

### 🛑 Line 42 — Deep Cyclomatic Spaghetti
* **Issue:** Found 6 levels of deeply nested if-else structures.
* **Action Taken:** Extracted logic blocks into clean helper functions and flattened the execution path.
```
