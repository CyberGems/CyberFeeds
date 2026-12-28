// One narrow row per visible article, local to the connection. Reuse the
// visibility view so counts agree with the list even for legacy Reddit posts.
// TEMP triggers participate in the writer's transaction, including rollbacks.
export const ARTICLE_COUNTS_SQL = `
  CREATE TEMP VIEW count_source AS
    SELECT id, feedId, read, starred, deletedAt, pubDate, hasVideo FROM visible_articles;
  CREATE TEMP TABLE article_counts AS SELECT * FROM count_source;
  CREATE UNIQUE INDEX temp.counts_id ON article_counts(id);
  CREATE INDEX temp.counts_feed ON article_counts(feedId);

  CREATE TEMP TRIGGER counts_insert AFTER INSERT ON main.articles BEGIN
    INSERT INTO article_counts SELECT * FROM count_source WHERE id = NEW.id;
  END;
  CREATE TEMP TRIGGER counts_delete AFTER DELETE ON main.articles BEGIN
    DELETE FROM article_counts WHERE id = OLD.id;
  END;
  CREATE TEMP TRIGGER counts_state AFTER UPDATE OF read, starred, deletedAt, pubDate, hasVideo ON main.articles BEGIN
    UPDATE article_counts SET read = NEW.read, starred = NEW.starred, deletedAt = NEW.deletedAt,
      pubDate = NEW.pubDate, hasVideo = NEW.hasVideo WHERE id = NEW.id;
  END;
  CREATE TEMP TRIGGER counts_visibility AFTER UPDATE OF title, snippet, link, feedId, id ON main.articles BEGIN
    DELETE FROM article_counts WHERE id = OLD.id;
    INSERT INTO article_counts SELECT * FROM count_source WHERE id = NEW.id;
  END;
  CREATE TEMP TRIGGER counts_source AFTER UPDATE OF url ON main.feeds WHEN NEW.url IS NOT OLD.url BEGIN
    DELETE FROM article_counts WHERE feedId = NEW.id;
    INSERT INTO article_counts SELECT * FROM count_source WHERE feedId = NEW.id;
  END;
`
