import { EXTENSION_JOBS, KNOWN_JOBS_EXTENSION, resolveExtensionConfig } from './extension';
import { Matrix } from '../types';

const FULL_SERVICES = {
  mysql: { image: 'mysql:8' },
  opensearch: { image: 'opensearchproject/opensearch:2' },
  rabbitmq: { image: 'rabbitmq:3' },
  valkey: { image: 'valkey:8' },
  nginx: { image: 'nginx:1.27' },
  'php-fpm': { image: 'php:8.3-fpm' },
};

const MATRIX: Matrix = {
  include: [{ php: '8.3', services: { ...FULL_SERVICES } }],
};

describe('EXTENSION_JOBS', () => {
  it('declares the check-extension jobs', () => {
    expect(Object.keys(EXTENSION_JOBS).sort()).toEqual([
      'coding-standard',
      'compile-extension',
      'e2e-test',
      'integration_test',
      'phpstan',
      'static-content',
      'unit-test-extension',
    ]);
  });

  it('keeps KNOWN_JOBS_EXTENSION in sync with the map keys', () => {
    expect([...KNOWN_JOBS_EXTENSION].sort()).toEqual(Object.keys(EXTENSION_JOBS).sort());
  });

  it('declares integration_test required tiers (no web)', () => {
    expect(EXTENSION_JOBS['integration_test'].services).toEqual([]);
    expect([...EXTENSION_JOBS['integration_test'].requiredServices!].sort()).toEqual([
      'cache',
      'db',
      'queue',
      'search',
    ]);
  });

  it('leaves the non-service jobs with empty defaults', () => {
    for (const name of ['unit-test-extension', 'compile-extension', 'coding-standard', 'phpstan', 'static-content']) {
      expect(EXTENSION_JOBS[name].services).toEqual([]);
      expect(EXTENSION_JOBS[name].requiredServices).toBeUndefined();
    }
  });

  it('declares phpstan, static-content and e2e-test as the opt-in jobs', () => {
    expect(EXTENSION_JOBS['phpstan'].enabledByDefault).toBe(false);
    expect(EXTENSION_JOBS['static-content'].enabledByDefault).toBe(false);
    expect(EXTENSION_JOBS['e2e-test'].enabledByDefault).toBe(false);
    for (const name of ['unit-test-extension', 'compile-extension', 'coding-standard', 'integration_test']) {
      expect(EXTENSION_JOBS[name].enabledByDefault).toBeUndefined();
    }
  });
});

describe('resolveExtensionConfig', () => {
  it('emits every known job', () => {
    const resolved = resolveExtensionConfig({}, MATRIX);
    expect(Object.keys(resolved).sort()).toEqual([
      'coding-standard',
      'compile-extension',
      'e2e-test',
      'integration_test',
      'phpstan',
      'static-content',
      'unit-test-extension',
    ]);
  });

  it('emits services={} for the non-service jobs', () => {
    const resolved = resolveExtensionConfig({}, MATRIX);
    for (const name of ['unit-test-extension', 'compile-extension', 'coding-standard', 'phpstan', 'static-content']) {
      expect(resolved[name].matrix.include[0].services).toEqual({});
    }
  });

  it('leaves phpstan disabled when the caller says nothing', () => {
    const resolved = resolveExtensionConfig({}, MATRIX);
    expect(resolved['phpstan'].enabled).toBe(false);
    expect(resolved['coding-standard'].enabled).toBe(true);
  });

  it('leaves e2e-test disabled until the caller opts in', () => {
    expect(resolveExtensionConfig({}, MATRIX)['e2e-test'].enabled).toBe(false);
    expect(resolveExtensionConfig({ jobs: { 'e2e-test': true } }, MATRIX)['e2e-test'].enabled).toBe(true);
  });

  it('leaves static-content disabled when the caller says nothing', () => {
    expect(resolveExtensionConfig({}, MATRIX)['static-content'].enabled).toBe(false);
  });

  it('enables static-content when the caller opts in', () => {
    expect(resolveExtensionConfig({ jobs: { 'static-content': true } }, MATRIX)['static-content'].enabled).toBe(true);
    expect(resolveExtensionConfig({ jobs: { 'static-content': {} } }, MATRIX)['static-content'].enabled).toBe(true);
    expect(
      resolveExtensionConfig({ jobs: { 'static-content': { enabled: true } } }, MATRIX)['static-content'].enabled,
    ).toBe(true);
  });

  it('honors an explicit opt-out for static-content', () => {
    expect(resolveExtensionConfig({ jobs: { 'static-content': false } }, MATRIX)['static-content'].enabled).toBe(false);
    expect(
      resolveExtensionConfig({ jobs: { 'static-content': { enabled: false } } }, MATRIX)['static-content'].enabled,
    ).toBe(false);
  });

  it('e2e-test includes the web tier on top of the integration_test services', () => {
    const resolved = resolveExtensionConfig({}, MATRIX);
    expect(Object.keys(resolved['e2e-test'].matrix.include[0].services!).sort()).toEqual([
      'mysql',
      'nginx',
      'opensearch',
      'php-fpm',
      'rabbitmq',
      'valkey',
    ]);
  });

  it('leaves admin 2FA alone in e2e-test unless the caller asks', () => {
    expect(resolveExtensionConfig({ jobs: { 'e2e-test': true } }, MATRIX)['e2e-test'].disable_admin_2fa).toBe(false);
    expect(
      resolveExtensionConfig({ jobs: { 'e2e-test': { disable_admin_2fa: true } } }, MATRIX)['e2e-test'].disable_admin_2fa,
    ).toBe(true);
  });

  it('does not emit disable_admin_2fa on jobs that never sign in to the admin', () => {
    expect(resolveExtensionConfig({}, MATRIX)['integration_test'].disable_admin_2fa).toBeUndefined();
  });

  it('enables phpstan when the caller opts in', () => {
    expect(resolveExtensionConfig({ jobs: { phpstan: true } }, MATRIX)['phpstan'].enabled).toBe(true);
    expect(resolveExtensionConfig({ jobs: { phpstan: {} } }, MATRIX)['phpstan'].enabled).toBe(true);
    expect(
      resolveExtensionConfig({ jobs: { phpstan: { enabled: true } } }, MATRIX)['phpstan'].enabled,
    ).toBe(true);
  });

  it('integration_test includes mysql/search/queue/cache but NOT nginx/php-fpm', () => {
    const resolved = resolveExtensionConfig({}, MATRIX);
    expect(Object.keys(resolved['integration_test'].matrix.include[0].services!).sort()).toEqual([
      'mysql',
      'opensearch',
      'rabbitmq',
      'valkey',
    ]);
  });

  it('keeps integration_test required tiers even when caller overrides services to []', () => {
    const resolved = resolveExtensionConfig(
      { jobs: { integration_test: { services: [] } } },
      MATRIX,
    );
    expect(Object.keys(resolved['integration_test'].matrix.include[0].services!).sort()).toEqual([
      'mysql',
      'opensearch',
      'rabbitmq',
      'valkey',
    ]);
  });

  it('throws on a typo in the job name', () => {
    expect(() => resolveExtensionConfig({ jobs: { 'inteegration_test': false } }, MATRIX)).toThrow(
      /unknown job "inteegration_test" for kind "extension"/
    );
  });

  it('throws when a store-only job name is used', () => {
    expect(() => resolveExtensionConfig({ jobs: { 'smoke-test': false } }, MATRIX)).toThrow(
      /unknown job "smoke-test" for kind "extension"/
    );
  });
});
