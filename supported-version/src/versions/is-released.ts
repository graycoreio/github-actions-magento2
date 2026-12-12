/**
 * A version can be specified ahead of its release. Until its `release` date it is not released.
 */
export const isReleased = (version: { release: string }, date: Date): boolean => date >= new Date(version.release);
