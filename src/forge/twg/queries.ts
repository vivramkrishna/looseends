// Persisted Teamwork Graph queries (plan §15.3). Registered once per app id from a site admin's browser
// session (POST /gateway/api/twg/cypher-queries); the Cypher text lives on Atlassian's side and in README.
// Keys below are for the development app id 2ac8dcb6-…; the listed Marketplace app id needs its own.
export const PERSISTED_QUERIES = {
  ownedPages: '8e0779d0-8e3f-46bf-a6f9-292c95749990',
  ownedPagesCoauthors: '26bcfa85-510b-4231-8207-874160f5e0cc',
  teammates: '131aac59-2690-4e90-89bc-10510e277c9c',
} as const;
