import type { Config } from 'jest';

const config: Config = {
  moduleFileExtensions: ['js', 'json', 'ts'],
  rootDir: '.',
  testRegex: '.*\\.spec\\.ts$',
  transform: { '^.+\\.(t|j)s$': 'ts-jest' },
  collectCoverageFrom: ['src/**/*.ts', '!src/main.ts', '!src/db/seed-cli.ts'],
  coverageDirectory: './coverage',
  testEnvironment: 'node',
  testTimeout: 30000,
  setupFiles: ['<rootDir>/test/silenciar-logs.ts'],
};

export default config;
