import { GithubActionsMatrix } from "./matrix-type";

const PACKAGE_REPOSITORIES: Record<string, string> = {
    'mage-os/project-community-edition': 'https://repo.mage-os.org/',
    'mage-os/project-minimal-edition': 'https://repo.mage-os.org/',
    'magento/project-community-edition': 'https://mirror.mage-os.org/',
};

export const NIGHTLY_PACKAGE_REPOSITORIES: Record<string, string> = {
    'mage-os/project-community-edition': 'https://nightly.mage-os.org',
    'magento/project-community-edition': 'https://upstream-nightly.mage-os.org',
};

/**
 * Sets each entry's `repository` to the Composer repository that serves its package.
 */
export const addRepositories = (matrix: GithubActionsMatrix, repositories = PACKAGE_REPOSITORIES): GithubActionsMatrix => ({
    ...matrix,
    include: matrix.include.map((entry) => {
        const packageName = entry.magento.split(':')[0];
        const entryRepository = repositories[packageName];
        if (entryRepository === undefined) {
            throw new Error(`No known repository for "${packageName}"`);
        }
        return { ...entry, repository: entryRepository };
    }),
});
