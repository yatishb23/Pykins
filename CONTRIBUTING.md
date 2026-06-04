# Contributing to Pykins

First off, thank you for considering contributing to Pykins! It's people like you that make Pykins such a great tool for the community. 

Whether you're fixing a bug, adding a new feature, or improving documentation, we welcome your help.

## Code of Conduct

By participating in this project, you are expected to uphold a welcoming, inclusive, and professional environment. Please be respectful to all contributors and users.

## How Can I Contribute?

### 1. Reporting Bugs
If you find a bug, please open an issue on the repository. Be sure to include:
- Your operating system and Python version.
- Steps to reproduce the bug.
- Any relevant logs (you can copy build logs directly from the Pykins dashboard).

### 2. Suggesting Enhancements
Have an idea for a new feature? We'd love to hear it! Open an issue describing the feature, why it would be useful, and how you imagine it working.

### 3. Submitting Pull Requests
1. **Fork the Repository:** Create your own fork of the project.
2. **Create a Branch:** Create a branch for your feature or bugfix (`git checkout -b feature/amazing-feature`).
3. **Write Code:** 
   - Ensure your code follows the existing style guidelines.
   - For frontend changes (Vanilla JS/CSS), keep it dependency-free.
   - For backend changes, ensure type hints are used for FastAPI.
4. **Test:** Manually verify your changes. If you added a new pipeline feature, run a test job to ensure it executes correctly across operating systems (if applicable).
5. **Commit:** Commit your changes with clear, descriptive commit messages (`git commit -m 'Add amazing feature'`).
6. **Push & PR:** Push your branch and open a Pull Request against the `main` branch.

## Development Setup

### Backend (FastAPI)
The backend is located in the root directory.
1. Create a virtual environment: `python -m venv venv`
2. Install dependencies: `pip install -r requirements.txt`
3. Run the server locally.

### Frontend (Vanilla JS)
The frontend is completely static and located in the `web/` directory.
- No build tools (`npm`, `webpack`, etc.) are required. 
- You can edit HTML, CSS, and JS files directly.
- Ensure any new CSS follows the enterprise design system documented in `web/css/style.css`.

## Architecture Guidelines

- **Simplicity First:** Pykins is designed to be lightweight. Avoid adding heavy third-party libraries unless absolutely necessary.
- **Frontend Dependencies:** We strictly avoid frontend frameworks (React, Vue) to keep the UI lightning-fast and easy to debug. Stick to Vanilla JS and native DOM APIs.
- **Responsive Design:** If you modify the UI, ensure it works seamlessly on both mobile devices and ultra-wide monitors. Use the `.truncate` and `.table-responsive` utility classes where appropriate.

## Getting Help
If you get stuck or need help understanding the architecture, feel free to ask questions in your Pull Request or Issue.

Happy coding! 🚀
