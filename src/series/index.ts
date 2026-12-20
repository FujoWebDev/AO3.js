import { InvalidIDError, isValidArchiveId, parseArchiveId } from "src/utils";
import {
  getSeriesAuthors,
  getSeriesBookmarkCount,
  getSeriesCompletionStatus,
  getSeriesDescription,
  getSeriesNotes,
  getSeriesPublishDate,
  getSeriesTitle,
  getSeriesUpdateDate,
  getSeriesWordCount,
  getSeriesWorkCount,
  getSeriesWorks,
} from "./getters";

import type { Series } from "types/entities";
import { loadSeriesPage } from "src/page-loaders";
import { collectAllPages } from "src/pagination";
import { getPagesCount } from "src/tags/search-getters";
import { getAsShortUrl, getSeriesUrl } from "src/urls";

export const getSeries = async ({
  seriesId,
  page,
}: {
  seriesId: string | number;
  page?: number;
}): Promise<Series> => {
  if (!isValidArchiveId(seriesId)) {
    throw new InvalidIDError(seriesId, "series");
  }

  const seriesPage = await loadSeriesPage({ seriesId, page });

  const seriesWorks = getSeriesWorks(seriesPage);
  const url = getSeriesUrl({ seriesId });

  return {
    id: parseArchiveId(seriesId),
    url,
    shortUrl: getAsShortUrl({ url }),
    name: getSeriesTitle(seriesPage),
    startedAt: getSeriesPublishDate(seriesPage),
    updatedAt: getSeriesUpdateDate(seriesPage),
    authors: getSeriesAuthors(seriesPage),
    description: getSeriesDescription(seriesPage),
    notes: getSeriesNotes(seriesPage),
    words: getSeriesWordCount(seriesPage),
    bookmarks: getSeriesBookmarkCount(seriesPage),
    complete: getSeriesCompletionStatus(seriesPage),
    workCount: getSeriesWorkCount(seriesPage),
    pages: {
      total: seriesWorks.length > 0 ? Math.max(1, getPagesCount(seriesPage)) : 0,
      current: page ?? 1,
    },
    works: seriesWorks,
  };
};

/**
 * `getSeries`, but with ALL the works: automatically goes through every page
 * and returns the series with all the works in one array.
 * Each page is a separate request, so if you need less pages, you can pass
 * in `maxPages` to stop early.
 */
export const getFullSeries = async ({
  seriesId,
  maxPages = null,
}: {
  seriesId: string | number;
  maxPages?: number | null;
}): Promise<Series> => {
  const seriesPages = await collectAllPages(
    getSeries,
    { seriesId },
    { maxPages },
  );

  return {
    ...seriesPages[seriesPages.length - 1],
    works: seriesPages.flatMap((seriesPage) => seriesPage.works),
  };
};
