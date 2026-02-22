module.exports = {
  testEnvironment: "node",
  testTimeout: 10000,
  verbose: true,
  collectCoverageFrom: [
    "utils/**/*.js",
    "server.js",
    "!utils/detectSandbox.js",
    "!node_modules/**",
  ],
  coveragePathIgnorePatterns: [
    "/node_modules/",
    "/responses/",
    "/logs/",
    "/data/",
    "/__tests__/",
  ],
  testMatch: ["**/__tests__/**/*.test.js", "**/*.spec.js"],
  setupFilesAfterEnv: ["<rootDir>/__tests__/setup.js"],
};
