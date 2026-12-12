import { onlyReleased } from "./get-released";

describe('onlyReleased', () => {
    const versions = [
        'mage-os/project-community-edition:4.0.0',
        'mage-os/project-community-edition:4.1.0',
    ];

    it('leaves out a version before its release date', () => {
        expect(onlyReleased('mage-os', versions, new Date('2026-11-30T23:59:59Z')))
            .toEqual(['mage-os/project-community-edition:4.0.0']);
    });

    it('keeps a version from its release date on', () => {
        expect(onlyReleased('mage-os', versions, new Date('2026-12-01T00:00:00Z'))).toEqual(versions);
    });

    it('keeps a version after its end of life', () => {
        expect(onlyReleased('mage-os', versions, new Date('2040-01-01T00:00:00Z'))).toEqual(versions);
    });
});
