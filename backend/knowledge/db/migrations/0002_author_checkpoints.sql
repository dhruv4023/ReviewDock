-- Several PR authors per repository (repositories.author_filter now holds a
-- comma-separated list such as "@me,alice"). Each author is searched
-- separately and keeps its own incremental checkpoint, so an author added
-- later still gets a full historical import.
--
-- Additive only: repositories.checkpoint_updated_at / full_import_done are
-- kept (no longer read) and their values are copied here.
CREATE TABLE repo_author_checkpoints (
    repo_id               INTEGER NOT NULL REFERENCES repositories(id) ON DELETE CASCADE,
    author                TEXT NOT NULL,                 -- lower-case login, or '@me'
    checkpoint_updated_at TEXT,
    full_import_done      INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (repo_id, author)
);

INSERT INTO repo_author_checkpoints (repo_id, author, checkpoint_updated_at, full_import_done)
SELECT id, lower(trim(author_filter)), checkpoint_updated_at, full_import_done
FROM repositories
WHERE checkpoint_updated_at IS NOT NULL OR full_import_done = 1;
