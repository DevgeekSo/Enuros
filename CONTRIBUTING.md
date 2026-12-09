# Contributing to Enuros

Thank you for your interest in contributing to **Enuros**! Whether you are fixing a bug, testing builds on macOS/Linux, adding a new integration, or polishing the UI, your contributions are welcome.

## Getting Started

1. **Fork & Clone** the repository:
   ```bash
   git clone https://github.com/<your-username>/Enuros.git
   cd Enuros
   ```

2. **Install dependencies** across root, server, client, and mobile:
   ```bash
   npm run setup
   ```

3. **Configure environment files** by copying `.env.example` to `.env` in `server/`, `client/`, and `mobile/`.

4. **Run locally**:
   ```bash
   npm start
   ```

## Before Submitting a Pull Request

- Create a focused branch (e.g., `feat/keyboard-shortcuts` or `fix/mobile-layout`).
- Keep changes scoped and clean—do **not** commit `.env` files, crash logs, or build outputs.
- Verify checks pass after your changes:
  ```bash
  npm run lint --prefix client
  npm run build --prefix client
  npm run build --prefix mobile
  ```
- Open a Pull Request referencing the related issue (e.g., `Closes #1`) and include screenshots/recordings for UI changes.

## Looking for a Place to Start?

Check issues labeled **`good first issue`** or **`help wanted`** in the [Issues tab](https://github.com/DevgeekSo/Enuros/issues).
