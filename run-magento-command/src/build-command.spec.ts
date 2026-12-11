import { buildMagentoArgs, buildMagentoCommands, resolveContainerPath } from './build-command';

describe('buildMagentoArgs', () => {
    it('prefixes the command with bin/magento and splits its arguments', () => {
        expect(buildMagentoArgs('  config:set general/locale/code   fr_FR ')).toEqual([
            'bin/magento', 'config:set', 'general/locale/code', 'fr_FR',
        ]);
    });

    it('throws on an empty command', () => {
        expect(() => buildMagentoArgs('   ')).toThrow('Magento command cannot be empty');
    });
});

describe('buildMagentoCommands', () => {
    it('returns a single command for a single line', () => {
        expect(buildMagentoCommands('cache:flush')).toEqual([['bin/magento', 'cache:flush']]);
    });

    it('returns one command per line, in order', () => {
        expect(buildMagentoCommands('config:set admin/captcha/enable 0\nindexer:reindex\ncache:flush')).toEqual([
            ['bin/magento', 'config:set', 'admin/captcha/enable', '0'],
            ['bin/magento', 'indexer:reindex'],
            ['bin/magento', 'cache:flush'],
        ]);
    });

    it('skips blank lines and handles CRLF line endings', () => {
        expect(buildMagentoCommands('\n  cache:clean  \r\n\r\n   \ncache:flush\n')).toEqual([
            ['bin/magento', 'cache:clean'],
            ['bin/magento', 'cache:flush'],
        ]);
    });

    it('throws when there is no command', () => {
        expect(() => buildMagentoCommands(' \n  \n')).toThrow('Magento command cannot be empty');
    });
});

describe('resolveContainerPath', () => {
    const workspace = '/home/runner/work/repo/repo';

    it('maps the workspace root to /var/www/html', () => {
        expect(resolveContainerPath('.', workspace)).toBe('/var/www/html');
    });

    it('maps a relative path under the workspace', () => {
        expect(resolveContainerPath('_ghamagento', workspace)).toBe('/var/www/html/_ghamagento');
    });

    it('maps an absolute path under the workspace', () => {
        expect(resolveContainerPath(`${workspace}/_ghamagento`, workspace)).toBe('/var/www/html/_ghamagento');
    });

    it('throws for a path outside the workspace', () => {
        expect(() => resolveContainerPath('/tmp/magento', workspace)).toThrow();
    });
});
