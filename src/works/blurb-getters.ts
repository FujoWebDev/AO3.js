import type { Author, WorkBlurbSummary } from "types/entities";
import { type CheerioAPI, load } from "cheerio/slim";
import {
  getWorkBookmarkCount,
  getWorkCommentCount,
  getWorkHits,
  getWorkKudosCount,
  getWorkLanguage,
  getWorkPublishedChapters,
  getWorkTotalChapters,
  getWorkWordCount,
  isAdultRating,
  isWorkCategory,
  isWorkRating,
  isWorkWarning,
} from "src/works/work-getters";
import {
  getAsShortUrl,
  getAuthorFromUrl,
  getSeriesUrl,
  getWorkDetailsFromUrl,
  getWorkUrl,
} from "src/urls";
import { isValidArchiveId, parseArchiveId, parseBlurbDate } from "src/utils";

// AO3 renders works with the same blurb markup in every listing (series pages,
// user works pages...), so they all share this parser.
export interface WorkBlurb extends CheerioAPI {
  kind: "WorkBlurb";
}

export const getWorkBlurb = (blurbHtml: string): WorkBlurbSummary => {
  const $work = load(blurbHtml) as WorkBlurb;

  const relativeUrl = $work("h4.heading a[href*='/works/']")
    .first()
    .attr("href");
  const title = $work("h4.heading a[href*='/works/']").first().text().trim();

  if (!relativeUrl || !title) {
    throw new Error("Work blurb is missing its title or URL");
  }

  const id = getWorkDetailsFromUrl({ url: relativeUrl }).workId;
  const url = getWorkUrl({ workId: id });
  const totalChapters = getWorkTotalChapters($work);
  const publishedChapters = getWorkPublishedChapters($work);
  const rating = getWorkBlurbRating($work);

  return {
    id: parseArchiveId(id),
    url,
    shortUrl: getAsShortUrl({ url }),
    source: "website",
    host: new URL(url).hostname,
    title,
    updatedAt: parseBlurbDate($work("p.datetime").text()),

    summary: getWorkBlurbSummary($work),
    rating,
    category: getWorkBlurbCategory($work),
    adult: isAdultRating(rating),
    fandoms: getWorkBlurbTags($work, "h5.fandoms a.tag"),
    tags: {
      warnings: getWorkBlurbWarnings($work),
      characters: getWorkBlurbTags($work, "li.characters a.tag"),
      relationships: getWorkBlurbTags($work, "li.relationships a.tag"),
      additional: getWorkBlurbTags($work, "li.freeforms a.tag"),
    },
    authors: getWorkBlurbAuthors($work),
    language: getWorkLanguage($work),
    words: getWorkWordCount($work),
    chapters: {
      published: publishedChapters,
      total: totalChapters,
    },
    series: getWorkBlurbSeries($work),
    complete: totalChapters !== null && totalChapters === publishedChapters,
    stats: {
      bookmarks: getWorkBookmarkCount($work),
      comments: getWorkCommentCount($work),
      kudos: getWorkKudosCount($work),
      hits: getWorkHits($work),
    },
  };
};

const getWorkBlurbSummary = ($work: WorkBlurb) => {
  const summary = $work("blockquote.summary").html();
  return summary ? summary.trim() : null;
};

const getWorkBlurbTags = ($work: WorkBlurb, selector: string) => {
  return $work(selector)
    .map((_index, element) => $work(element).text().trim())
    .get();
};

const getWorkBlurbRating = ($work: WorkBlurb) => {
  const rating = $work(".required-tags .rating").text().trim();
  if (!isWorkRating(rating)) {
    throw new Error(`An unknown rating was found in the work blurb: ${rating}`);
  }
  return rating;
};

const getWorkBlurbCategory = ($work: WorkBlurb) => {
  const text = $work(".required-tags .category").text().trim();
  if (text === "No category") {
    return null;
  }
  return text.split(", ").map((category) => {
    if (!isWorkCategory(category)) {
      throw new Error(
        `An unknown category was found in the work blurb: ${category}`,
      );
    }
    return category;
  });
};

const getWorkBlurbWarnings = ($work: WorkBlurb) => {
  return getWorkBlurbTags($work, "li.warnings a.tag").map((warning) => {
    if (!isWorkWarning(warning)) {
      throw new Error(
        `An unknown warning was found in the work blurb: ${warning}`,
      );
    }
    return warning;
  });
};

const getWorkBlurbSeries = ($work: WorkBlurb) => {
  return $work("ul.series > li")
    .map((_index, element) => {
      const link = $work(element).find("a[href*='/series/']");
      const id = link.attr("href")?.split("/series/")[1];
      if (!id || !isValidArchiveId(id)) {
        throw new Error(`Found non-numerical series id in work blurb: ${id}`);
      }

      const url = getSeriesUrl({ seriesId: id });
      return {
        id: parseArchiveId(id),
        url,
        shortUrl: getAsShortUrl({ url }),
        name: link.text().trim(),
        index: parseInt($work(element).find("strong").text().trim()),
      };
    })
    .get();
};

const getWorkBlurbAuthors = ($work: WorkBlurb) => {
  const authorLinks = $work("h4.heading a[rel='author']");

  // Anonymous works list "Anonymous" as plain text instead of an author link.
  if (
    authorLinks.length === 0 &&
    /\bby\s+Anonymous\s*$/.test($work("h4.heading").text())
  ) {
    return [{ username: "Anonymous", pseud: "Anonymous", anonymous: true }];
  }

  const authors: Author[] = [];
  authorLinks.each((_index, element) => {
    authors.push(getAuthorFromUrl({ url: element.attribs.href }));
  });

  if (authors.length === 0) {
    throw new Error("Work blurb is missing its author");
  }

  return authors;
};
