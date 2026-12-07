const { defineConfig, baseConfig, getSpecPattern, setupScreenshotOrdering, setupRetryRecording, setupLocalRunArchive } = require('./cypress.base.config');

/**
 * QA Environment Configuration
 */
module.exports = defineConfig({
  ...baseConfig,
  e2e: {
    ...baseConfig.e2e,
    baseUrl: 'https://www.saucedemo.com',
    specPattern: getSpecPattern(process.env.SPEC_PATTERN),
    setupNodeEvents(on, config) {
      setupScreenshotOrdering(on, config);
      setupRetryRecording(on);
      setupLocalRunArchive(on, config);
    },
    expose: {
      envName: 'qa',
      baseUrl: 'https://www.saucedemo.com',
      baseAPIUrl: 'https://restful-booker.herokuapp.com',
      // Non-functional checks run only when CI sets NFR_CHECKS=true (see the non-functional-testing skill).
      nfrChecks: process.env.NFR_CHECKS === 'true',
    },
  },
});
