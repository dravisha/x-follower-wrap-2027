# Personalize the data

A writer might want to know how many followers publish newsletters. A musician might care about studio credits. The graphic keeps the same monochrome style as you change the questions, evidence and findings.

## Scan first

Start with the handle and up to three types of followers. For a first look at the full audience, omit `--focus`. The preview is read-only and works on your existing export.

```sh
node scripts/generate.cjs --input private/followers.json --handle YOUR_HANDLE --focus "Engineers, Founders, Investors" --preview
```

**Compare the groups.** Each group shows its share of all nonempty bios, largest first. The preview also checks the roles in [the built-in vocabulary](../focus.js). If another group would outrank one you chose, it names both sets of roles and shows their percentages, matching terms and a finding or research lead for each. Check the strongest public leads for both sets before asking which roles to feature. Clearly distinguish reviewed facts from unverified bio mentions. If evidence is missing, say what remains to be checked. Ties favor your choices. These are the largest matches among the roles checked. A broad topic like software includes many more terms than a role like engineer.

- Keep your original groups with `--groups selected`, or switch to the highest concentrations with `--groups top`. A pending choice blocks `--draft` and `--final`. Rerun `--preview` with the chosen option for the relevant research questions. To mix groups, change `--focus` or revise the highlights file and preview again.
- Switching to a different lineup keeps details attached to retained groups. The generator sets aside separate achievement, company, investor and team research. To restore it, verify its relevance, put the adopted groups and reviewed sections in a new highlights file and preview that file.
- The term “Learners” triggers a review. The suggested Students group counts explicit student terms such as “undergrad” or “PhD candidate.” It excludes general references to learning, exploring and machine learning. If your interest is a specific activity, use an exact phrase such as “learning Python” with an accurate label.

**Choose the questions worth answering.** Look for notable work within your groups and promising leads in other industries. Broader themes and topic combinations can point you toward unexpected fields. Codex or Claude Code uses the results to ask four or five short questions about the findings, fewer when evidence is sparse. Ask for public verification, stronger examples or a closer look at a wider trend. The browser uses the data you provide. Optional logo lookup downloads artwork only.

To delegate editorial choices, pass `--delegate` during preview, editorial checks, draft and final generation. It keeps any explicitly selected groups. Otherwise it picks the largest roles. You still review the complete graphic text.

## Choose groups and details

Discovery combines engineers and developers when both occur and counts each profile once. An explicit narrower request stays narrow. A custom combined group keeps its label. Finance and fintech alone do not imply an investor role. Marketing roles include growth marketing and product marketing. The role dictionary recognizes selected translations such as “fundadora”, “ingénieur” and “investidora”. Review the displayed definitions and use your own terms for other local titles.

The browser’s **Follower groups to explore** field accepts one to three comma-separated groups. Familiar group names like “Writers” have built-in synonyms in [focus.js](../focus.js). Other labels match that exact word or phrase. For more control, copy [the creative example](../examples/creative.json) to `private/highlights.json` and change the words. Leave the browser’s group field empty when the file supplies groups. In the CLI, replace `--focus` with `--highlights private/highlights.json`. Use only one of these switches.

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
- Each group counts bios containing **any** of its terms. For a comparison, the same detail is measured inside and outside its group. “Newsletter” means the bio mentions one. Ownership or publication requires separate evidence.
- Generate a private research queue. The tool requires an unambiguous handle and skips protected profiles. Multiple account IDs using the same handle are excluded from individual research. Without a focus file, it offers founder, investor and tech candidates. You can omit this step for a bio-only wrap.

```sh
node scripts/shortlist.cjs --input private/followers.json --highlights private/highlights.json --out private/candidates.json
```

## Investigate people and accomplishments

The private queue includes your requested groups and `crossIndustryResearchLeads`, which can contain up to 40 candidates across 10 fields. Each field has at most four candidates with a suggested verification step. A person can also appear in a selected group. These are unverified leads. Codex or Claude Code must then investigate the public evidence in two passes.

1. **Check each chosen role.** Look for concrete work, like a researcher’s contribution to a published paper, an engineer’s open-source project, or a writer’s book. Confirm the identity, relevant dates and contribution with primary sources such as publisher catalogues, project credits, official rosters and company announcements.
2. **Look outside the chosen roles.** Review the rest of the export locally for public figures and institutions in other fields, including sport, arts, science and public service. Check exact handles and official profiles to avoid fan accounts and namesakes. Distinguish a direct institutional follow from an individual’s affiliation. Neither implies endorsement.

Keep protected accounts out of this research. Never upload the follower list. Show a short private preview with each verified accomplishment, why it is interesting and a supporting link. Keep a source ledger in `private/sources.md`. In the public version, describe the role and achievement anonymously unless the user explicitly approves a specific public name or handle. Avoid identifying private individuals through overly specific combinations of details.

Prefer a well-sourced achievement to a generic comparison of AI mentions. If evidence is thin, leave the claim out and explain the limitation privately.

To count a specific accomplishment, replace a detail’s `terms` with an `evidence` array. For example, use `{"label":"Published authors","evidence":[{"handle":"FOLLOWER","source":"HTTPS_SOURCE"}]}`. Replace both placeholders. Every handle must be a distinct follower in the group and must pass the protection check. One credible source per match is required. Keep dates and additional citations in `private/sources.md`. The program checks structure and membership. The researcher must actually read the source. Counts of confirmed matches are minimums.

### Build a brief for each group

Give every selected group its own line in the private review, largest group first. For each, identify **one specific accomplishment, a number that puts it in context, why it matters and the sources**. A group’s share of bios gives context about the audience. The second number should tell the reader something about the work itself.

| Group | What to investigate | What to verify before sharing |
| --- | --- | --- |
| Actors | Highest-grossing films with a confirmed acting credit | Check the studio or film credits, then the title’s [worldwide box office](https://www.the-numbers.com/box-office-records/worldwide/all-movies/cumulative/all-time). Record release year, currency and market. Attribute the gross to the film. |
| Musicians | Credited hits and their highest chart positions | Verify the precise performer, songwriter or producer credit with the label or release notes. Check the track’s chart history, such as the [UK Official Singles Chart](https://www.officialcharts.com/charts/singles-chart/). Identify the chart, peak rank and date. Never infer the musician’s favorite song. |
| Investors | Which actual funds the partners manage and how large those funds are | Match current positions to official firm rosters. Check the fund name, vintage, currency and size in a closing announcement or filing. Keep a single vehicle’s size separate from firm-wide assets. |
| Engineers | Teams represented and what members worked on | Confirm current affiliations in official team listings and contributions in release notes, repositories or project credits. Count distinct verified teams and name a contribution when disclosure is appropriate. |
| Founders | Five or ten highest-funded companies among those verified | Check founder roles and financing disclosures. Rank distinct companies, document the subtotal for the chosen number and show overall verified funding with the company count. |
| Other groups | A concrete result in their own field | Look for published books, official competition results, exhibition credits or comparable work. Verify the title and a useful measure, such as awards won or a tournament placing. |

Use the record for the specific title, fund, team or achievement in the source ledger. The directory links above are starting points. If a group has no solid lead, check more candidates from its queue and alternative sources, then try another relevant measure. Offer a supported substitute or state what could not be verified. Never switch groups without asking. Skip weak filler and avoid borrowing an unrelated achievement from a different group.

### Add verified achievements

Add a `milestones` array alongside `focus` in `private/highlights.json`. Use up to three achievements from distinct followers present in the export with no protected flag. Here is a fictional example. Replace the placeholders and claim with independently verified information.

```json
{
  "focus": [{"label": "Writers", "terms": ["writer", "author", "novelist"]}],
  "milestones": [
    {
      "handle": "FOLLOWER",
      "group": "Writers",
      "field": "Literature",
      "fact": "A novelist who won two national book prizes",
      "roleSource": "HTTPS_PROFILE_SOURCE",
      "source": "HTTPS_PRIZE_ARCHIVE"
    }
  ]
}
```

For a group-specific achievement, set the optional `group` to the exact `focus` label, including case. The generator checks that the follower matches that group. Leave `group` out for a separate discovery across the wider audience. Provide genuine HTTPS URLs for both the public role and the accomplishment. Only the field (up to 22 characters) and fact (up to 64) appear in the copy. Write an anonymous, single-line description without links or handles. Review for accidental identification before sharing.

When you have both verified teams and achievements, the infographic shows teams by default. Use `--bottom milestones` to feature a mix of achievements from different groups, or even a single verified award. Both can appear in the PDF and X drafts as space allows.

## Compare each group with other bios

For example, if 12 of 40 writer bios mention newsletters, that’s 30%. If 6 of the 60 remaining bios mention them, that’s 10%. The difference is 20 percentage points. The second count excludes everyone in the first group, even if they also matched another selected group.

The generator looks for meaningful comparisons in explicit details and recurring words. It screens out words that define the group, generic phrases and trivial differences. A featured keyword comparison needs at least 30 bios on each side, five matching bios in the group and a share at least five percentage points higher than in the remaining bios. An externally verified count is a minimum. There’s no corresponding outside rate unless those profiles receive the same review.

The PDF shows a short selection. Check the aggregate counts in `summary.json` after rendering. These are descriptive comparisons, and a small sample can give unstable estimates.

## Workplace discovery

The preview looks beyond the built-in logos for repeated organization names and handles. Review `workplaceResearchCandidates` in the private shortlist. The `mentions` count can include fans or former employees. The `current` count requires explicit role wording such as “Engineer at Tidal AI”. Both count distinct public profiles. Protected accounts, name-only records and ambiguous handles are excluded. The parser favors clear English role descriptions and can miss other wording.

To feature an employer, check the organization and any aliases, then add an entry like this fictional example to your highlights file.

```json
{"employer":{"label":"Tidal AI","aliases":["@tidal_ai"]}}
```

Run the shortlist again with the revised file and a new output path. Check every entry in `matches` for the correct organization, current role and account. If a match is ambiguous, narrow the aliases or leave out the claim. The generator calculates the count directly from the export and requires at least three matches. You cannot supply a count. The headline describes what followers say in their bios. A logo can identify a self-reported workplace. The reviewed affiliations caption requires separate role evidence. Selecting another reviewed story with `--lead` changes both the graphic and the opening of each post.

### Automatic company logos

By default the CLI ranks work affiliations across the full export, regardless of the groups chosen for the percentage chart. It counts distinct public profiles per company, including independently checked roles. Aliases count once per person. A fan, former role or bare mention is insufficient. Ties use alphabetical order. The top ten are selected before checking for artwork. If a logo is unavailable, its slot is omitted. There is no substitution from further down the list.

1. Inspect `workplaceLogoCandidates` in the private shortlist. It includes role matches for small employers and exact names that still need checking. Confirm ambiguous names and handles and check that each organization is an employer. Matching relies on recognizable role descriptions and can miss less explicit bios.
2. The CLI uses the bundled marks and [Simple Icons](https://simpleicons.org/) installed by `npm ci`. It can fetch [Sarvam AI’s own mark](https://www.sarvam.ai/brand) or look up a public company domain through Google’s site icon service. Site icons may differ from a full logomark. The browser’s optional lookup uses pinned Simple Icons assets from jsDelivr and Sarvam’s brand host. Requests can reveal the requested company and the requester’s IP. No logo lookup uses Apify, X credentials, account handles or bios.
3. For a missing company, independently check its public domain. Add a `workplaces` entry in the private highlights file. Exact aliases can merge known spellings. Exclude a misclassification and run the shortlist again. Never copy an arbitrary URL from a profile. This example illustrates the format.

```json
{
  "workplaces": [
    {"label": "Sarvam AI", "aliases": ["@SarvamAI"], "domain": "sarvam.ai"},
    {"label": "Example Studio", "exclude": true}
  ]
}
```

A mapping alone cannot create an affiliation or set a count. Unknown handles stay private. A self-reported workplace can appear in the logo grid even if there is only one matching bio. The optional numeric workplace headline still needs three matches and separate review.

| CLI mode | Behavior |
|---|---|
| `--logos auto` | Default. Match local artwork, then use available public domains for missing logos. |
| `--logos offline` | Use only installed or bundled artwork. The fictional workflow also blocks live logo requests. |
| `--logos reviewed` | Include only companies with an independently checked current role in `teams`. |
| `--logos off` | Omit company logos. |

Use the same options for the text draft and final export. If the names change between them, the approval check asks for a new draft. Verify the artwork visually before posting. The standalone browser stays offline until its logo checkbox is enabled and does not perform arbitrary domain lookups.

## Optional financial figures and logos

[This fictional file](../examples/highlights.json) shows the fields. Add only relevant arrays alongside `focus`. Leave them out entirely for other audiences. The example URLs are intentionally rejected outside demo mode.

| Section | Required fields in each row | What appears in the image |
| --- | --- | --- |
| `founders` | `handle`, `roleSource`, `company`, `space`, `fundingUSD`, `source`, `asOf` | Top five verified companies by funding, labeled by industry |
| `investors` | `handle`, `roleSource`, `firm`, `role`, `aumUSD`, `source`, `asOf` | Combined firm-wide assets under management |
| `teams` | `handle`, `roleSource`, and either `label` or a bundled `key` | Independently reviewed current roles. A named company can include `domain` and `aliases`. |

Use HTTPS links, whole USD amounts and ISO dates like `2025-12-31`. For disclosed lower bounds add `"minimum": true`. Use `partner` or `managing director` as the investor role. Count each company or firm once, with one representative per organization. Keep one company per founder in the ranking. The graphic ranks up to five companies. Use `raised` for that subtotal, `raisedTen` for the top-ten subtotal when at least ten companies are verified, and `raisedAll` for the total across all `companyCount` verified companies. Use the actual number of companies covered by each figure. The subtotals overlap, so never add them together. Use consistent organization names so aliases cannot inflate totals. Avoid adding rounds to a lifetime total, counting a valuation as investment, or adding a single fund to its firm’s assets. Describe reporting dates and coverage privately.

For a newly reviewed employer, use a public name such as `{"label":"Stripe","handle":"FOLLOWER","roleSource":"HTTPS_SOURCE"}` with real evidence. Existing files still work. The bundled team keys are `openai`, `anthropic`, `deepmind`, `microsoft` (Microsoft Research), `nvidia`, `amazon`, `mistral`, `ibm`, `netflix` and `oracle`. Any employer with sufficient evidence and matching artwork can appear. Check for former roles, ambiguous words and false positives. A follow implies no endorsement.

## When several fields stand out

A pie chart can show **different fields** in the same audience. It counts each classified bio once. Related terms such as engineer and developer share one field. Multi-field profiles get their own slice. The legend shows up to four individual fields plus Other and Multiple fields. The chart states how many bios lack a recognized role and excludes those bios from the percentages. The group row above still divides by *all* nonempty bios and allows overlap.

The field chart appears automatically when at least 60 bios and 20% of the bios classify, four fields each cover at least five bios and 5% of classified bios, and no slice exceeds two thirds. Reviewed teams and achievements take priority. Use `--bottom fields` to choose this panel explicitly. Review field definitions and scope before sharing. Match language describes bio text, not a verified career history.

## Find a story worth sharing

A high share of engineers can start a search for shipped tools or recognizable teams. For other groups, add [films, songs and papers](WORKS.md) after confirming their credits. An agent can research candidates with access to public sources. The offline script never fetches a source or checks whether a claim is true.

Run the private check on your reviewed highlights before making a draft.

```sh
node scripts/generate.cjs --input private/followers.json --highlights private/highlights.json --groups selected --editorial
```

The check looks for empty groups, repeated facts, broad superlatives, word-frequency comparisons and generic claims. Each warning suggests a direction for further research. Compare the proposed headline with another supported result. Remove or replace weak claims and repeat the check. If a group has no confirmed result, keep that limitation clear. The same notes appear outside the draft in the terminal and in the offline review panel. They stay out of the PNG and PDF.

The layout follows the evidence. Funding and assets stay separate. A collection of films, singles or publications can form a dedicated list. A mix of unrelated fields can feature one accomplishment per group. The selected groups stay in order by share, even when a smaller group has the most interesting story. If the evidence only supports a bio summary, the wrap can still show that summary.

The topic chart uses a fixed English vocabulary in [topics.js](../topics.js). It excludes the chosen role terms and topics already covered by the achievements. Each subject needs at least three public matches and a share of at least 0.5% of nonempty bios. A bio counts once per subject. Mentions indicate what people wrote in their bios.

## Review and render

Here is a complete example for someone who wants to keep Writers, Designers and Educators from the supplied creative example. Run the commands separately. Stop after the preview to choose the groups, then stop after the draft to approve the entire infographic in text.

```sh
node scripts/generate.cjs --input private/followers.json --highlights examples/creative.json --preview
```

```sh
node scripts/generate.cjs --input private/followers.json --highlights examples/creative.json --groups selected --draft --review-file private/infographic.txt
```

**Review the full infographic in text.** The draft uses the same layout choices as the image. Read from the header through the footnote, including every chart value, table row, headline figure and logo name. Bracketed headings explain the layout. The private notes below the footnote and any alternate facts are outside the graphic. This step creates no image, PDF or post.

**What would you keep, cut or swap in the infographic?** In a conversation, ask the agent for two or three alternative facts from your data. For the CLI, choose from these options. They change the content while preserving the visual style.

| Option | What it controls |
| --- | --- |
| `--lead "Writers"` | Lead with a reviewed work or achievement for this selected group. Keep the same choice for the approved export. |
| `--bottom topics` | Show other recurring subjects when at least two pass the filters. |
| `--spotlight 2` | Promote a numbered finding from the current preview, using one of the available numbers from 1 to 5. |
| `--omit 1,3` | Drop numbered highlights. Use the original preview numbers and keep the spotlight out of this list. |
| `--chart themes` or `--chart pairs` | Show broad topics or themes appearing together when available. A verified founder ranking takes precedence. |
| `--bottom words` or `--bottom comparisons` | Prefer keywords or additional supported comparisons. With two or three featured achievements, the keyword option keeps the stories and puts common keywords below them. |
| `--bottom milestones` or `--bottom teams` | Choose between verified achievements and workplace logos when both are available. |
| `--bottom fields` | Use a pie of mutually exclusive roles instead of the other closing sections. |
| `--word-shares` | Show the share of nonempty bios containing each word in the keyword chart. |

By default, preview and draft print to the terminal only. Adding `--review-file private/comparison.txt` to `--preview` saves just the audience comparison. Adding `--review-file private/infographic.txt` to `--draft` saves just the complete graphic text. Show this full text in chat and link the file. Choose a fresh filename for changes. Use the approved file with `--final` to block an export if any displayed text changed. For exports directly under `private/`, the CLI also checks `private/infographic.txt` if it exists and no other file was specified. Use an explicit path for a different revision. The file check compares text only. The person reviewing the draft decides whether to approve.

Rerun the preview if the groups or evidence change, since the numbered findings can change too. Show the complete revised draft after each edit. When the infographic text is approved, carry the same options into `--final` and choose a fresh folder.

```sh
node scripts/generate.cjs --input private/followers.json --highlights examples/creative.json --groups selected --final --review-file private/infographic.txt --out private/final
```

Review `wrap.png` and `report.pdf` against the source notes. Expect one PDF page, with a second only for substantial reviewed research. Check that the short and long X drafts use the correct groups, comparisons and totals before sharing.

## How the counts work

- Import UTF-8 CSV, TSV, JSON or JSONL. Keep `user_id`, `screen_name`, `name`, `description` and `protected` when available. A `Name,Bio` CSV also works. Select several files in the browser or repeat `--input` for one account.
- Rows deduplicate by account ID, then by an unambiguous handle. With names alone each row counts independently, so avoid mixing a stripped CSV with its original export. Mixed source handles and following lists are rejected when the metadata is present.
- Theme percentages divide by nonempty bios, including protected rows in aggregate. A bio can match several groups but counts once within each. Percentages can total more than 100%. The default eight themes and keyword rules are English-oriented. URLs, handles and common filler words are excluded from keyword rankings. A word must appear in two or more bios.
- The Founders group ignores job titles such as “founder's office” while retaining a separate founder role in the same bio. A startup mention still counts in the broader Startups & founders theme. Literal keyword counts can include “founder” even when the role does not match.
- Company and @mention counts ignore email addresses and links. Explicit company handles and plain company names can count as mentions. Verify employment separately before displaying team affiliations.
- Missing bios, changing lists, ambiguous descriptions and collection limits affect results. Read the output as a snapshot of what people wrote. It cannot establish follow dates, complete job histories or a census of an entire audience.
