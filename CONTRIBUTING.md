# Contributing to unspaghettify

First off, thank you for taking the time to contribute to `unspaghettify`! We are thrilled to have you here.

This document guides you through setting up your local development environment and submitting pull requests.

---

## 🛠️ Local Development Setup

To get started, make sure you have [Node.js](https://nodejs.org/) installed, then follow these steps:

1. **Fork and clone the repository:**
   ```bash
   git clone https://github.com/your-username/unspaghettify.git
   cd unspaghettify
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Build the project:**
   ```bash
   npm run build
   ```

4. **Run the CLI locally:**
   ```bash
   node dist/index.js ./path/to/some/messy_code.js
   ```

---

## 🏗️ Project Structure

* `src/index.ts`: The main entrypoint, commander configuration, interactive prompts, and terminal diff printing logic.
* `src/analyzer.ts`: The offline static analysis engine that reads file structures to compute Spaghetti Scores.
* `src/refactor.ts`: The OpenAI-compatible BYOK refactoring client.

---

## 🚀 How to Contribute

1. **Create a branch** for your feature or bug fix:
   ```bash
   git checkout -b feature/cool-new-heurisic
   ```
2. **Implement changes** (and run `npm run build` to verify there are no TypeScript compiler errors).
3. **Commit your modifications**:
   ```bash
   git commit -m "feat: add new desperation comment triggers"
   ```
4. **Push your branch and open a Pull Request** to the main repository for review.

Please keep changes focused and respect the existing project formatting.
