# The Cypress image bundles Node 26.15.0, which CVE-2026-143945 (memory corruption in JSON.parse) affects, so take the
# fixed binary from the official image. Remove this stage and the COPY below once the Cypress image bundles 26.15.1 or
# later.
FROM node:26.15.1-trixie-slim AS node

FROM cypress/browsers:latest

COPY --from=node /usr/local/bin/node /usr/local/bin/node

WORKDIR /e2e

# Install Xvfb for headless browser execution
RUN apt-get update && \
    apt-get install -y xvfb && \
    rm -rf /var/lib/apt/lists/*

# Copy dependency files
COPY package*.json ./

# Copy scripts directory (needed for postinstall script)
COPY scripts/ ./scripts/

# Build arguments for test configuration
ARG LANGUAGE=en
ARG TARGET_ENV=dev
ARG COLOUR_THEME=default
ARG PARALLEL_STREAMS=3
ARG BROWSER=chrome
ARG SPEC_PATTERN="cypress/**/*.spec.js"
ARG CHUNK_STRATEGY="unified"

# Set CI environment variable first (required for postinstall script)
ENV CI=true

# Set environment variables from build args
ENV LANGUAGE=${LANGUAGE} \
    TARGET_ENV=${TARGET_ENV} \
    COLOUR_THEME=${COLOUR_THEME} \
    PARALLEL_STREAMS=${PARALLEL_STREAMS} \
    BROWSER=${BROWSER} \
    SPEC_PATTERN=${SPEC_PATTERN} \
    CHUNK_STRATEGY=${CHUNK_STRATEGY}

# Install dependencies
RUN npm ci

# Copy remaining project files
COPY . .

# Generate localization and colour files that are not committed to the repo
RUN npm run pretest

# Default command: run tests in parallel
CMD ["npm", "run", "test:parallel"]
