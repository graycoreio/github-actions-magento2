import { getMatrixForKind } from "./get-matrix-for-kind";


describe('getMatrixForKind for mage-os', () => {
    const project = "mage-os";
    
    it('returns a matrix for `latest`', () => {
        const result = getMatrixForKind("latest", project);

        expect(result.magento).toBeDefined();
        expect(result.include).toBeDefined();
    });

    it('returns a single-element matrix for with a matrix "magento" for `latest`', () => {
        const result = getMatrixForKind("latest", project);
        expect(result.magento.length).toEqual(1);
        expect(result.include.length).toEqual(1);
        expect(result.magento[0]).toEqual(result.include[0].magento);
    });

    it('returns a matrix for `currently-supported`', () => {
        const result = getMatrixForKind("currently-supported", project);

        expect(result.magento).toBeDefined();
        expect(result.include).toBeDefined();
    });

    it('returns a matrix for `all`', () => {
        const result = getMatrixForKind("all", project);

        expect(result.magento).toBeDefined();
        expect(result.include).toBeDefined();
    });

    it('returns a matrix for valid `custom`', () => {
        const result = getMatrixForKind("custom", project, "mage-os/project-community-edition:1.0.0");

        expect(result.magento).toBeDefined();
        expect(result.include).toBeDefined();
        expect(result.magento[0]).toBe('mage-os/project-community-edition:1.0.0');
    });

    it('returns a matrix nightly`', () => {
        const result = getMatrixForKind("nightly", project);
        expect(result.magento).toBeDefined();
        expect(result.include).toBeDefined();
        expect(result.magento[0]).toBe('mage-os/project-community-edition:@alpha');
    });

    it('returns a matrix for the next release when using `nightly`', () => {
        const result = getMatrixForKind("nightly", project, "mage-os/project-community-edition:next");

        expect(result.magento).toBeDefined();
        expect(result.include).toBeDefined();
    });

    it('returns a single-element matrix for with a matrix "magento" for `nightly`', () => {
        const result = getMatrixForKind("nightly", project);
        expect(result.magento.length).toEqual(1);
        expect(result.include.length).toEqual(1);
        expect(result.magento[0]).toEqual(result.include[0].magento);
    });
    
    it('errors for invalid `custom``', () => {
        expect(() => getMatrixForKind("custom", project)).toThrow();
    });
})


describe('getMatrixForKind for magento-open-source', () => {
    const project = "magento-open-source";

    it('returns a matrix nightly`', () => {
        const result = getMatrixForKind("nightly", project);
        expect(result.magento).toBeDefined();
        expect(result.include).toBeDefined();
    });

    it('returns a matrix for `latest`', () => {
        const result = getMatrixForKind("latest", project);
        console.log(result);
        expect(result.magento).toBeDefined();
        expect(result.include).toBeDefined();
    });

    it('returns a single-element matrix for with a matrix "magento" for `latest`', () => {
        const result = getMatrixForKind("latest", project);
        expect(result.magento.length).toEqual(1);
        expect(result.include.length).toEqual(1);
        expect(result.magento[0]).toEqual(result.include[0].magento);
    });

    it('returns a matrix for `currently-supported`', () => {
        const result = getMatrixForKind("currently-supported", project);

        expect(result.magento).toBeDefined();
        expect(result.include).toBeDefined();
    });

    it('returns a matrix for `all`', () => {
        const result = getMatrixForKind("all", project);

        expect(result.magento).toBeDefined();
        expect(result.include).toBeDefined();
    });

    it('returns a matrix for valid `custom`', () => {
        const result = getMatrixForKind("custom", project, "magento/project-community-edition:2.4.2");

        expect(result.magento).toBeDefined();
        expect(result.include).toBeDefined();
    });

    it('returns a matrix for the next release when using `nightly`', () => {
        const result = getMatrixForKind("nightly", project, "magento/project-community-edition:next");

        expect(result.magento).toBeDefined();
        expect(result.include).toBeDefined();
    });

    it('returns a single-element matrix for with a matrix "magento" for `nightly`', () => {
        const result = getMatrixForKind("nightly", project);
        expect(result.magento.length).toEqual(1);
        expect(result.include.length).toEqual(1);
        expect(result.magento[0]).toEqual(result.include[0].magento);
    });

    it('returns a matrix for valid multiple `custom`', () => {
        const result = getMatrixForKind("custom", project, "magento/project-community-edition:2.4.2,magento/project-community-edition:2.4.3");

        expect(result.magento).toBeDefined();
        expect(result.include).toBeDefined();
    });

    it('errors for invalid `custom``', () => {
        expect(() => getMatrixForKind("custom", project)).toThrow();
    });
})
describe('getMatrixForKind for ecosystem', () => {
    const project = "ecosystem";

    it('returns the latest version of every project for `latest`', () => {
        const result = getMatrixForKind("latest", project);

        expect(result.magento).toEqual([
            "mage-os/project-community-edition",
            "mage-os/project-minimal-edition",
            "magento/project-community-edition",
        ]);
        expect(result.include.map((entry) => entry.magento)).toEqual(result.magento);
    });

    it('returns the nightly version of every project for `nightly`', () => {
        const result = getMatrixForKind("nightly", project);

        expect(result.magento).toEqual([
            "mage-os/project-community-edition:@alpha",
            "magento/project-community-edition:@alpha",
        ]);
        expect(result.include.map((entry) => entry.repository)).toEqual([
            "https://nightly.mage-os.org",
            "https://upstream-nightly.mage-os.org",
        ]);
    });

    it('returns the versions of every project for `all`', () => {
        const result = getMatrixForKind("all", project);
        const perProject = ["mage-os", "mage-os-minimal", "magento-open-source"]
            .flatMap((p) => getMatrixForKind("all", p).magento);

        expect(result.magento).toEqual(perProject);
    });

    it('returns the currently supported versions of every project for `currently-supported`', () => {
        const result = getMatrixForKind("currently-supported", project);
        const perProject = ["mage-os", "mage-os-minimal", "magento-open-source"]
            .flatMap((p) => getMatrixForKind("currently-supported", p).magento);

        expect(result.magento).toEqual(perProject);
    });

    it('sets the repository that serves each package', () => {
        const result = getMatrixForKind("latest", project);

        expect(result.include.map((entry) => entry.repository)).toEqual([
            "https://repo.mage-os.org/",
            "https://repo.mage-os.org/",
            "https://mirror.mage-os.org/",
        ]);
    });

    it('returns a matrix for `custom` versions from different projects', () => {
        const result = getMatrixForKind("custom", project, "mage-os/project-community-edition:1.0.0,magento/project-community-edition:2.4.8");

        expect(result.magento).toEqual([
            "mage-os/project-community-edition:1.0.0",
            "magento/project-community-edition:2.4.8",
        ]);
    });
})

describe('getMatrixForKind repository', () => {
    it('throws a helpful exception for `nightly` of a project without one', () => {
        expect(() => getMatrixForKind("nightly", "mage-os-minimal")).toThrow('Project "mage-os-minimal" has no nightly version');
    });

    it.each(["mage-os", "mage-os-minimal", "magento-open-source"])('does not set a repository for %s', (project) => {
        const result = getMatrixForKind("latest", project);

        expect(result.include[0].repository).toBeUndefined();
    });
})

describe('getMatrixForKind for `preview`', () => {
    it.each(["mage-os", "mage-os-minimal", "magento-open-source", "ecosystem"])('holds every `usable` version of %s', (project) => {
        const preview = getMatrixForKind("preview", project).magento;

        expect(preview).toEqual(expect.arrayContaining(getMatrixForKind("usable", project).magento));
    });
});
