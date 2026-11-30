module.exports = {
  rootDir: 'src',
  testRegex: '.*\\.test\\.ts$',
  testEnvironment: 'node',
  moduleNameMapper: { '^@/(.*)$': '<rootDir>/$1' },
  transform: {
    '^.+\\.tsx?$': [
      'ts-jest',
      { tsconfig: { module: 'commonjs', moduleResolution: 'node', types: ['jest', 'node'] } },
    ],
  },
};
