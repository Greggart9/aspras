from __future__ import annotations

from dataclasses import dataclass
import re

from app.services.text_preprocessor import preprocess_text

# Compact English stopword list preserving domain terms and short academic acronyms.
_STOPWORDS: frozenset[str] = frozenset(
    {
        "a", "about", "above", "across", "after", "again", "against", "all", "also", "although",
        "am", "among", "an", "and", "another", "any", "are", "around", "as", "at", "be", "because",
        "been", "before", "being", "below", "between", "both", "but", "by", "can", "cannot",
        "could", "did", "do", "does", "doing", "done", "during", "each", "either", "enough",
        "etc", "even", "every", "few", "for", "from", "further", "had", "has", "have", "having",
        "he", "her", "here", "hers", "herself", "him", "himself", "his", "how", "however", "i",
        "if", "in", "into", "is", "it", "its", "itself", "just", "least", "less", "many", "may",
        "me", "might", "more", "most", "much", "must", "my", "myself", "neither", "no", "nor",
        "not", "now", "of", "off", "often", "on", "once", "one", "only", "or", "other", "our",
        "ours", "ourselves", "out", "over", "own", "per", "rather", "same", "several", "she",
        "should", "since", "so", "some", "still", "such", "than", "that", "the", "their", "theirs",
        "them", "themselves", "then", "there", "therefore", "these", "they", "this", "those",
        "through", "throughout", "thus", "to", "too", "toward", "towards", "under", "until", "up",
        "upon", "us", "use", "used", "using", "various", "very", "via", "was", "we", "well",
        "were", "what", "when", "where", "whereas", "whether", "which", "while", "who", "whom",
        "whose", "why", "will", "with", "within", "without", "would", "yet", "you", "your",
    }
)

# Generic academic filler terms that add noise when appearing standalone as keywords
_ACADEMIC_FILLER: frozenset[str] = frozenset(
    {
        "abstract", "approach", "approaches", "article", "author", "authors", "based", "case",
        "conclusion", "conclusions", "context", "data", "demonstrate", "demonstrates", "develop",
        "developed", "developing", "effect", "effects", "evaluate", "evaluated", "evaluates",
        "evaluating", "evidence", "examine", "examines", "existing", "experiment", "experimental",
        "experiments", "finding", "findings", "framework", "however", "impact", "impacts",
        "improve", "improved", "improving", "include", "includes", "including", "investigate",
        "investigates", "investigating", "method", "methodology", "methods", "model", "models",
        "new", "novel", "paper", "papers", "present", "presented", "presents", "problem",
        "propose", "proposed", "proposes", "provide", "provides", "recent", "report", "research",
        "result", "results", "review", "show", "shows", "significant", "study", "studies",
        "system", "systems", "technique", "techniques", "university", "work", "works",
    }
)

# Preserved meaningful short academic acronyms (2-3 chars)
_MEANINGFUL_SHORT_ACRONYMS: frozenset[str] = frozenset(
    {
        "ai", "ml", "dl", "rl", "cv", "vr", "ar", "xr", "ux", "ui", "os", "db", "qa", "bi", "5g",
        "6g", "rf", "pv", "ev", "dc", "ac", "iot", "nlp", "llm", "dna", "rna", "mri", "ecg", "eeg",
        "hiv", "gis", "gps", "sql", "api", "cpu", "gpu", "fpga", "asic", "led", "mems",
    }
)

_SENTENCE_SPLIT_RE = re.compile(r"(?:[.!?;:\n]+|\s+—\s+|\s+–\s+)")
_TOKEN_RE = re.compile(r"[A-Za-z0-9][A-Za-z0-9+/#'-]*")
_NUMERIC_ONLY_RE = re.compile(r"^[0-9.,:%+-]+$")


@dataclass(frozen=True)
class KeywordCandidate:
    phrase: str
    normalized_phrase: str
    frequency: int
    in_title: bool
    first_position: int


def normalize_keyword_phrase(phrase: str) -> str:
    return " ".join(phrase.strip().lower().split())


def _is_valid_token(token: str) -> bool:
    low = token.lower().strip("-'")
    if not low:
        return False
    if _NUMERIC_ONLY_RE.match(low):
        return False
    if len(low) <= 1:
        return False
    if len(low) == 2 and low not in _MEANINGFUL_SHORT_ACRONYMS:
        return False
    return True


def _is_valid_candidate(tokens: list[str]) -> bool:
    if not tokens or len(tokens) > 3:
        return False
    lows = [t.lower().strip("-'") for t in tokens]
    if any(not _is_valid_token(t) for t in lows):
        return False
    # Boundary words must not be stopwords
    if lows[0] in _STOPWORDS or lows[-1] in _STOPWORDS:
        return False
    if len(lows) == 1:
        if lows[0] in _STOPWORDS or lows[0] in _ACADEMIC_FILLER:
            return False
    else:
        # Multi-word phrases must contain at least one non-filler, non-stopword content token
        if all(tok in _STOPWORDS or tok in _ACADEMIC_FILLER for tok in lows):
            return False
    return True


def extract_keyword_candidates(
    title: str,
    abstract: str,
    *,
    min_ngram: int = 1,
    max_ngram: int = 3,
    max_candidates: int = 64,
    max_input_chars: int = 16000,
) -> list[KeywordCandidate]:
    """Deterministically generate source-grounded 1-to-3 word keyword candidates
    without crossing sentence boundaries.
    """
    clean_title = preprocess_text(title, max_chars=2000, allow_empty=True)
    clean_abstract = preprocess_text(abstract, max_chars=max_input_chars, allow_empty=True)

    segments: list[tuple[str, bool]] = []
    if clean_title:
        for seg in _SENTENCE_SPLIT_RE.split(clean_title):
            if seg.strip():
                segments.append((seg.strip(), True))
    if clean_abstract:
        for seg in _SENTENCE_SPLIT_RE.split(clean_abstract):
            if seg.strip():
                segments.append((seg.strip(), False))

    if not segments:
        return []

    stats: dict[str, dict[str, object]] = {}
    position = 0

    for segment, is_title in segments:
        raw_tokens = _TOKEN_RE.findall(segment)
        if not raw_tokens:
            continue
        for i in range(len(raw_tokens)):
            position += 1
            for n in range(min_ngram, max_ngram + 1):
                if i + n > len(raw_tokens):
                    break
                ngram_tokens = [tok.strip("-'") for tok in raw_tokens[i : i + n]]
                if not _is_valid_candidate(ngram_tokens):
                    continue
                phrase = " ".join(ngram_tokens)
                if len(phrase) > 80:
                    continue
                norm = normalize_keyword_phrase(phrase)
                entry = stats.get(norm)
                if entry is None:
                    stats[norm] = {
                        "phrase": phrase,
                        "normalized": norm,
                        "frequency": 1,
                        "in_title": is_title,
                        "first_position": position,
                    }
                else:
                    entry["frequency"] = int(entry["frequency"]) + 1
                    if is_title:
                        entry["in_title"] = True

    candidates = [
        KeywordCandidate(
            phrase=str(val["phrase"]),
            normalized_phrase=str(val["normalized"]),
            frequency=int(val["frequency"]),
            in_title=bool(val["in_title"]),
            first_position=int(val["first_position"]),
        )
        for val in stats.values()
    ]

    # Deterministic candidate bounding: prioritize title presence, frequency, multi-word specificity, then order
    candidates.sort(
        key=lambda c: (
            -int(c.in_title),
            -c.frequency,
            -(1 if " " in c.normalized_phrase else 0),
            c.first_position,
            c.normalized_phrase,
        )
    )
    return candidates[:max_candidates]
