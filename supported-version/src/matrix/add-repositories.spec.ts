import { addRepositories, NIGHTLY_PACKAGE_REPOSITORIES } from "./add-repositories";
import { GithubActionsMatrix, PackageMatrixVersion } from "./matrix-type";

const matrixFor = (magento: string): GithubActionsMatrix => ({
    magento: [magento],
    include: [<PackageMatrixVersion>{ magento }],
});

describe('addRepositories', () => {
    it('sets the repository that serves the package', () => {
        expect(addRepositories(matrixFor("mage-os/project-community-edition:4.1.0")).include[0].repository)
            .toBe("https://repo.mage-os.org/");
        expect(addRepositories(matrixFor("magento/project-community-edition:2.4.8")).include[0].repository)
            .toBe("https://mirror.mage-os.org/");
    });

    it('sets the nightly repository that serves the package', () => {
        expect(addRepositories(matrixFor("mage-os/project-community-edition:@alpha"), NIGHTLY_PACKAGE_REPOSITORIES).include[0].repository)
            .toBe("https://nightly.mage-os.org");
        expect(addRepositories(matrixFor("magento/project-community-edition:@alpha"), NIGHTLY_PACKAGE_REPOSITORIES).include[0].repository)
            .toBe("https://upstream-nightly.mage-os.org");
    });

    it('throws a helpful exception for a package without a known repository', () => {
        expect(() => addRepositories(matrixFor("acme/project:1.0.0"))).toThrow('No known repository for "acme/project"');
    });
})
