export const PUBLICATION_TYPES = [
  "JOURNAL_ARTICLE",
  "CONFERENCE_PAPER",
  "BOOK",
  "BOOK_CHAPTER",
  "OTHER"
] as const;

export type PublicationType = (typeof PUBLICATION_TYPES)[number];

export const PUBLICATION_STATUSES = ["DRAFT", "PENDING", "VERIFIED", "REJECTED"] as const;
export type PublicationStatus = (typeof PUBLICATION_STATUSES)[number];

export const PUBLICATION_TYPE_LABELS: Readonly<Record<PublicationType, string>> = {
  JOURNAL_ARTICLE: "Journal article",
  CONFERENCE_PAPER: "Conference paper",
  BOOK: "Book",
  BOOK_CHAPTER: "Book chapter",
  OTHER: "Other"
};

export const PUBLICATION_VENUE_LABELS: Readonly<Record<PublicationType, string>> = {
  JOURNAL_ARTICLE: "Journal name",
  CONFERENCE_PAPER: "Conference or proceedings name",
  BOOK: "Publisher",
  BOOK_CHAPTER: "Book title or publication venue",
  OTHER: "Publication venue"
};

export const PUBLICATION_STATUS_LABELS: Readonly<Record<PublicationStatus, string>> = {
  DRAFT: "Draft",
  PENDING: "Pending review",
  VERIFIED: "Verified",
  REJECTED: "Rejected"
};

export const PUBLICATION_LIMITS = {
  titleMin: 5,
  titleMax: 500,
  abstractSubmitMin: 50,
  abstractMax: 10_000,
  venueMax: 300,
  maxKeywords: 10,
  keywordMax: 100,
  minYear: 1900,
  rejectionReasonMin: 10,
  rejectionReasonMax: 2000,
  approvalNotesMax: 1000
} as const;
