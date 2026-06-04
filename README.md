# Pykins CI/CD

Pykins is a modern, lightweight, and fast CI/CD server designed for simplicity and performance. Built with a Python FastAPI backend and a dependency-free Vanilla JS frontend, Pykins provides a seamless enterprise-grade experience without the overhead of traditional CI tools.

## Features

- **🚀 Lightweight & Fast:** No heavy dependencies or complex JVM setups required.
- **🛠️ YAML Pipelines:** Define your build steps clearly using simple YAML configurations.
- **🔄 Real-time Build Logs:** Watch your builds execute live via WebSocket streaming.
- **🚦 Queue Management:** View and manage pending and running jobs in real-time.
- **🔐 Secrets Management:** Securely store SSH keys, passwords, and API tokens for injection into build environments.
- **💻 Modern Enterprise UI:** A fully responsive, clean dashboard designed for high information density and ease of use.
- **🔌 Multi-Platform:** Designed to run jobs seamlessly on Windows, Linux, or macOS runners.

## Quick Start

### Prerequisites
- Python 3.9+
- A modern web browser

### Installation

1. **Clone the repository:**
   ```bash
   git clone https://github.com/yourusername/pykins.git
   cd pykins
   ```

2. **Set up a virtual environment (recommended):**
   ```bash
   python -m venv venv
   source venv/bin/activate  # On Windows: venv\Scripts\activate
   ```

3. **Install dependencies:**
   ```bash
   pip install -r requirements.txt
   ```

4. **Start the Pykins Server:**
   ```bash
   python -m pykins.main
   ```
   *(Or whatever your entry point script is named, e.g., `uvicorn main:app --reload`)*

5. **Access the Dashboard:**
   Open your browser and navigate to `http://localhost:8000` (or the port specified in your console output).

## Creating Your First Job

1. Log into the Pykins dashboard.
2. Click **New Job** from the Dashboard or Jobs view.
3. Define your SCM repository (e.g., a GitHub URL).
4. Write your Pipeline YAML. Example:
   ```yaml
   pipeline:
     agent: any
     stages:
       - name: Build
         steps:
           - name: Install Dependencies
             run: pip install -r requirements.txt
       - name: Test
         steps:
           - name: Run Pytest
             run: pytest tests/
   ```
5. Click **Build Now** to watch your pipeline execute in real time!

## Architecture

Pykins uses a decoupled architecture for maximum speed and simplicity:
- **Backend:** A RESTful API built on FastAPI, handling job scheduling, process execution, and WebSocket log streaming.
- **Frontend:** A pure HTML/CSS/JS Single Page Application (SPA). No Node.js, React, or build steps required. The UI is lightning fast and easy to modify.

## License

This project is licensed under the MIT License - see the LICENSE file for details.
