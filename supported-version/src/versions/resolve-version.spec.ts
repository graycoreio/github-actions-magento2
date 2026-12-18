import { getIndividualVersionsForProject, getNextVersionsForProject } from "./get-versions-for-project";
import { resolveVersion } from "./resolve-version";

describe('resolveVersion', () => {
    it('returns a released version as it is specified', () => {
        expect(resolveVersion('magento-open-source', 'magento/project-community-edition:2.4.6-p3'))
            .toEqual(getIndividualVersionsForProject('magento-open-source')['magento/project-community-edition:2.4.6-p3']);
    });

    it('resolves a range to the newest release inside it', () => {
        const range = 'magento/project-community-edition:>=2.4.5 <2.4.6';

        expect(resolveVersion('magento-open-source', range)).toEqual({
            ...getIndividualVersionsForProject('magento-open-source')['magento/project-community-edition:2.4.5-p14'],
            magento: range,
        });
    });

    it('resolves a package name to its newest release', () => {
        const newest = resolveVersion('magento-open-source', 'magento/project-community-edition');
        const unbounded = resolveVersion('magento-open-source', 'magento/project-community-edition:>=2.3');

        expect(newest).toEqual({ ...unbounded, magento: 'magento/project-community-edition' });
    });

    it('leaves `upstream` off a version that stands for several releases', () => {
        expect(resolveVersion('mage-os', 'mage-os/project-community-edition:4.0.0')).toHaveProperty('upstream');
        expect(resolveVersion('mage-os', 'mage-os/project-community-edition:>=4.0 <4.1')).not.toHaveProperty('upstream');
        expect(resolveVersion('mage-os', 'mage-os/project-community-edition')).not.toHaveProperty('upstream');
    });

    it('resolves `next` to the stack under development, dated like the newest release', () => {
        const newest = resolveVersion('mage-os', 'mage-os/project-community-edition');

        expect(resolveVersion('mage-os', 'mage-os/project-community-edition:next')).toEqual({
            ...getNextVersionsForProject('mage-os')['mage-os/project-community-edition:next'],
            release: newest?.release,
            eol: newest?.eol,
        });
    });

    describe('with a version specified ahead of its release', () => {
        const beforeRelease = new Date('2026-11-30T23:59:59Z');
        const afterRelease = new Date('2026-12-01T00:00:00Z');

        it('resolves the version by its own name', () => {
            expect(resolveVersion('mage-os', 'mage-os/project-community-edition:4.1.0', beforeRelease)).toBeDefined();
        });

        it('resolves a package name to the newest release as of the date', () => {
            const individual = getIndividualVersionsForProject('mage-os');

            expect(resolveVersion('mage-os', 'mage-os/project-community-edition', beforeRelease)?.release)
                .toEqual(individual['mage-os/project-community-edition:4.0.0'].release);
            expect(resolveVersion('mage-os', 'mage-os/project-community-edition', afterRelease)?.release)
                .toEqual(individual['mage-os/project-community-edition:4.1.0'].release);
        });

        it('does not resolve a range that only holds the unreleased version', () => {
            expect(resolveVersion('mage-os', 'mage-os/project-community-edition:>=4.1 <4.2', beforeRelease)).toBeUndefined();
            expect(resolveVersion('mage-os', 'mage-os/project-community-edition:>=4.1 <4.2', afterRelease)).toBeDefined();
        });

        it('dates `next` like the newest release as of the date', () => {
            expect(resolveVersion('mage-os', 'mage-os/project-community-edition:next', beforeRelease)?.release)
                .toEqual(getIndividualVersionsForProject('mage-os')['mage-os/project-community-edition:4.0.0'].release);
        });
    });

    it('only resolves the packages of the given project', () => {
        expect(resolveVersion('mage-os', 'magento/project-community-edition')).toBeUndefined();
        expect(resolveVersion('ecosystem', 'magento/project-community-edition')).toBeDefined();
        expect(resolveVersion('ecosystem', 'mage-os/project-community-edition:next')).toBeDefined();
    });

    it.each([
        'magento/project-community-edition:1.0.0',
        'magento/project-community-edition:>=9.0 <9.1',
        'magento/project-community-edition:^2.4',
        'taco/project:next',
        'taco',
    ])('returns undefined for %s', (name) => {
        expect(resolveVersion('magento-open-source', name)).toBeUndefined();
    });
});
