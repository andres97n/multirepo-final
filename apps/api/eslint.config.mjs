import nest from '@repo/config-eslint/nest';

const MONGO_DRIVERS = ['mongoose', 'mongoose/*', 'mongodb', 'mongodb/*'];
const POSTGRES_DRIVERS = [
  'drizzle-orm',
  'drizzle-orm/*',
  'drizzle-kit',
  'drizzle-kit/*',
  'pg',
  'pg/*',
  '@electric-sql/pglite',
  '@electric-sql/pglite/*',
];

const MESSAGE =
  'Import database ports from src/infra/database/core instead of the driver (AC-M04.9 / AC-M05.9).';

/** Forbids the given driver packages; each adapter dir lifts only its own. */
function driverRule(group) {
  // `no-restricted-imports` skips `import()`. A raw slash would end an esquery regex.
  const names = group.filter((name) => !name.endsWith('/*')).join('|');
  const driver = `^(${names})($|/)`.replaceAll('/', '\\u002F');
  return {
    'no-restricted-imports': ['error', { patterns: [{ group, message: MESSAGE }] }],
    'no-restricted-syntax': [
      'error',
      ...[
        `ImportExpression > Literal.source[value=/${driver}/]`,
        `ImportExpression > TemplateLiteral.source > TemplateElement[value.raw=/${driver}/]`,
      ].map((selector) => ({ selector, message: MESSAGE })),
    ],
  };
}

export default [
  ...nest,
  {
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      // Nest module classes are decorated containers with no body.
      '@typescript-eslint/no-extraneous-class': ['error', { allowWithDecorator: true }],
    },
  },
  {
    // AC-M04.9 / AC-M05.9: drivers may only be imported inside their own adapter.
    files: ['src/**/*.ts', 'test/**/*.ts'],
    rules: driverRule([...MONGO_DRIVERS, ...POSTGRES_DRIVERS]),
  },
  // @module:db-mongo
  {
    files: ['src/infra/database/mongo/**/*.ts'],
    rules: driverRule(POSTGRES_DRIVERS),
  },
  // @end-module:db-mongo
  // @module:db-postgres
  {
    files: ['src/infra/database/postgres/**/*.ts'],
    rules: driverRule(MONGO_DRIVERS),
  },
  // @end-module:db-postgres
  // Module adapters (e.g. auth) follow the same rule as the infra adapters:
  // each mongo/postgres folder lifts only its engine's group (specs/testing included).
  // @module:db-mongo
  {
    files: ['src/modules/*/mongo/**/*.ts'],
    rules: driverRule(POSTGRES_DRIVERS),
  },
  // @end-module:db-mongo
  // @module:db-postgres
  {
    files: ['src/modules/*/postgres/**/*.ts'],
    rules: driverRule(MONGO_DRIVERS),
  },
  // @end-module:db-postgres
];
