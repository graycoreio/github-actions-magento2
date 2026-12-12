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

    it('only resolves the packages of the given project', () => {
        expect(resolveVersion('mage-os', 'magento/project-community-edition')).toBeUndefined();
        expect(resolveVersion('ecosystem', 'magento/project-community-edition')).toBeDefined();
        expect(resolveVersion('ecosystem', 'mage-os/project-minimal-edition:next')).toBeDefined();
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
