# Personalize the data

Start with a question rather than a fixed set of professions. A writer might ask how many fellow writers run newsletters. A musician might want to find producers with studio credits. The same graphic can answer either question.

## Choose groups and details

The browser’s **Follower groups to explore** field accepts one to three comma-separated groups. Familiar group names like “Writers” have built-in synonyms in [focus.js](../focus.js). Other labels match that exact word or phrase. For more control, copy [the creative example](../examples/creative.json) to `private/highlights.json` and change the words. Leave the browser’s group field empty when the file supplies groups.

```json
{
  "focus": [
    {
      "label": "Writers",
      "terms": ["writer", "writers", "author", "authors", "novelist"],
      "details": [
        {"label": "Newsletters", "terms": ["newsletter", "newsletters", "substack"]},
        {"label": "Books", "terms": ["book", "books", "novel", "novels"]}
      ]
    }
  ]
}
```

- Choose up to three groups per image and five details total. Terms match whole words or phrases, case-insensitively. Include common variants. Group labels have a 24-character limit and detail labels have a 26-character limit.
- Each group counts bios containing **any** of its terms. A detail counts only within its group. “Newsletter” means the bio mentions one. Ownership or publication requires separate evidence.
- Generate a private research queue. The tool skips profiles flagged protected and requires a handle. Without a focus file, it offers founder, investor and tech candidates. You can omit this step for a bio-only wrap.

```sh
node scripts/shortlist.cjs --input private/followers.json --highlights private/highlights.json --out private/candidates.json
```

Treat profiles as leads. Verify identity and current role against authoritative public sources. Prefer publisher catalogues, festival programs, official rosters, company announcements or public filings. Use only relevant public information. Keep the source ledger private. If a user requested a deep dive, do that research before finalizing the graphic.

To count a specific accomplishment, replace a detail’s `terms` with an `evidence` array. For example, use `{"label":"Published authors","evidence":[{"handle":"FOLLOWER","source":"HTTPS_SOURCE"}]}`. Replace both placeholders. Every handle must be a distinct follower in the group and must pass the protection check. One credible source per match is required. Keep dates and additional citations in `private/sources.md`. The program checks structure and membership. The researcher must actually read the source. Counts of confirmed matches are minimums.

## Compare each group with other bios

Start with the most frequent words and overlapping themes. Try a relevant detail for each group, including a link you might not expect. You can use the same detail across several groups. Keep the definition consistent throughout.

If no details are supplied, the generator looks for a standout keyword among each group’s 12 most common words. It excludes defining words and requires at least 30 bios on each side, five mentions in the group and a difference of at least five percentage points. These exploratory comparisons are prompts for closer reading.

The PDF compares each detail with the bios outside that particular group. For example, if 12 of 40 writers mention newsletters, that’s 30%. If 6 of the 60 remaining bios mention them, that’s 10%. The difference is 20 percentage points. A group can overlap with other chosen groups. An externally checked accomplishment has no comparable outside rate unless the other profiles received the same review. These comparisons are descriptive and can be unstable for small groups.

## Optional financial figures and logos

[This fictional file](../examples/highlights.json) shows the fields. Add only relevant arrays alongside `focus`. Leave them out entirely for other audiences. The example URLs are intentionally rejected outside demo mode.

| Section | Required fields in each row | What appears in the image |
| --- | --- | --- |
| `founders` | `handle`, `roleSource`, `company`, `space`, `fundingUSD`, `source`, `asOf` | Up to five industries ranked by verified company funding and a combined total |
| `investors` | `handle`, `roleSource`, `firm`, `role`, `aumUSD`, `source`, `asOf` | Combined firm-wide assets under management |
| `teams` | `handle`, `roleSource`, `key` | Logos of teams with reviewed current roles |

Use HTTPS links, whole USD amounts and ISO dates like `2025-12-31`. For disclosed lower bounds add `"minimum": true`. Use `partner` or `managing director` as the investor role. Count each company or firm once, with one representative per organization. Keep one company per founder in the ranking. Use consistent organization names so aliases cannot inflate totals. Avoid adding rounds to a lifetime total, counting a valuation as investment, or adding a single fund to its firm’s assets. Describe reporting dates and coverage privately.

The included team keys are `openai`, `anthropic`, `deepmind`, `microsoft` (Microsoft Research), `nvidia`, `amazon`, `mistral`, `ibm`, `netflix` and `oracle`. Without reviewed teams, a custom wrap shows group keywords. A general wrap can show explicitly labeled mentions from this ten-company list. Check for former roles, ambiguous words and false positives. A follow implies no endorsement.

## Generate

```sh
node scripts/generate.cjs --input private/followers.json --highlights private/highlights.json --out private/final
```

Profile choices drive the first row, the detail table, statistics and both drafts. A founder ranking takes the table position when supplied. VC assets and company funding take the two large totals when supplied. The longer draft retains every group detail.

## How the counts work

- Import UTF-8 CSV, TSV, JSON or JSONL. Keep `user_id`, `screen_name`, `name`, `description` and `protected` when available. A `Name,Bio` CSV also works. Select several files in the browser or repeat `--input` for one account.
- Rows deduplicate by account ID, then by an unambiguous handle. With names alone each row counts independently, so avoid mixing a stripped CSV with its original export. Mixed source handles and following lists are rejected when the metadata is present.
- Theme percentages divide by nonempty bios, including protected rows in aggregate. A bio can match several groups but counts once within each. Percentages can total more than 100%. The default eight themes and keyword rules are English-oriented. URLs, handles and common filler words are excluded from keyword rankings. A word must appear in two or more bios.
- The Founders group ignores job titles such as “founder's office” while retaining a separate founder role in the same bio. A startup mention still counts in the broader Startups & founders theme. Literal keyword counts can include “founder” even when the role does not match.
- Company and @mention counts ignore email addresses and links. Explicit company handles and plain company names can count as mentions. Verify employment separately before displaying team affiliations.
- Missing bios, changing lists, ambiguous descriptions and collection limits affect results. Read the output as a snapshot of what people wrote. It cannot establish follow dates, complete job histories or a census of an entire audience.
