FROM cypress/browsers:26.15.1

WORKDIR /e2e

# Copy dependency files
COPY package*.json ./

# Copy scripts directory (needed for postinstall script)
COPY scripts/ ./scripts/

# Build arguments for test configuration
ARG LANGUAGE=en
ARG TARGET_ENV=dev
ARG COLOUR_THEME=default
ARG PARALLEL_STREAMS=3
# native or cypress-start; empty lets the runner choose
ARG PARALLEL_ENGINE=""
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
    PARALLEL_ENGINE=${PARALLEL_ENGINE} \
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
