import { getIndividualVersionsForProject } from "../versions/get-versions-for-project";
import { isReleased } from "../versions/is-released";

export const onlyReleased = (project: string, versions: string[], date: Date): string[] => {
    const individual = getIndividualVersionsForProject(project);
    return versions.filter((version) => isReleased(individual[version], date));
}
