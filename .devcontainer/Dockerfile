FROM mcr.microsoft.com/devcontainers/javascript-node:24

# Fail the build when any stage of a pipeline fails (e.g. `curl | sh`).
SHELL ["/bin/bash", "-o", "pipefail", "-c"]

# openssh-server: lets the host's herdr attach to this container as a saved SSH machine.
# gh: GitHub CLI for working with pull requests and workflow runs (the repo is hosted on GitHub).
# chromium: browser launched (headless) by the chrome-devtools MCP server, see /.mcp.json.
# socat: relays Chromium's DevTools port (bound to 127.0.0.1 only) to the container's network interface,
#   so it can be published to the host (docker-compose.yml).
# (zsh and oh-my-zsh already come with the base image.)
RUN apt-get update \
    && apt-get install -y --no-install-recommends openssh-server gh chromium fonts-liberation socat \
    && rm -rf /var/lib/apt/lists/* \
    && mkdir -p /run/sshd \
    # node's password is locked by default, which makes sshd refuse even key logins.
    && usermod -p '*' node

# Read by /.mcp.json: when set, chrome-devtools-mcp launches this browser headless instead of trying to
# attach to a desktop Chrome (which does not exist in the container).
ENV CHROME_PATH=/usr/bin/chromium

# herdr runs a server inside the container; the host's herdr attaches to it over SSH.
# Installed system-wide so it is on PATH for non-interactive SSH commands. Tracks the latest release;
# client and server only need to be compatible, not identical.
RUN curl -fsSL https://herdr.dev/install.sh | HERDR_INSTALL_DIR=/usr/local/bin sh

# Claude Code CLI, installed system-wide via npm (not as a devcontainer feature). Auto-update is disabled
# in compose; rebuild the image to upgrade.
RUN npm install -g @anthropic-ai/claude-code
