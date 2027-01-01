module.exports = {
  moduleFileExtensions: ['js', 'json', 'ts'],
  rootDir: './',
  testRegex:
    'test/(reviews|push|episode-airing|stats|catalog|people|user-media|fixes|ingestion)/.*\\.db\\.spec\\.ts$',
  transform: { '^.+\\.(t|j)s$': 'ts-jest' },
  testEnvironment: 'node',
  testTimeout: 30000,
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
    '^@ratingo/node-telemetry$': '<rootDir>/../../packages/node-telemetry/src',
  },
};
