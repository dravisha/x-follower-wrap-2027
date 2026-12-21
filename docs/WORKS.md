# Films, chart hits and papers

A list of public credits can show what your followers worked on. Ask the user whether to feature specific titles. A distinctive title can identify a contributor even when their name is absent. If they prefer more anonymity, use a broader [achievement](RESEARCH.md#add-verified-achievements) and leave out the title.

## Add a checked work

After you agree on the groups, add a `works` array alongside `focus` in `private/highlights.json`. Use up to 12 distinct works across the whole wrap. The following excerpt uses invented records. The reserved example addresses work only in a fictional rehearsal with matching invented followers and the `--fictional` flag.

```json
{
  "focus": [
    {"label": "Actors", "terms": ["actor", "actress"]},
    {"label": "Musicians", "terms": ["singer", "musician", "songwriter"]},
    {"label": "Researchers", "terms": ["researcher", "scientist"]}
  ],
  "works": [
    {
      "kind": "film",
      "group": "Actors",
      "handle": "mock_cast",
      "title": "Night Bloom",
      "context": "Voice actor",
      "year": 2023,
      "grossUSD": 14000000,
      "asOf": "2024-06-30",
      "roleSource": "https://studio.invalid/night-bloom/cast",
      "source": "https://box-office.invalid/night-bloom/worldwide"
    },
    {
      "kind": "song",
      "group": "Musicians",
      "handle": "mock_music",
      "title": "My Bicycle",
      "context": "Lark singles",
      "year": 2024,
      "peak": 3,
      "asOf": "2024-06-30",
      "roleSource": "https://label.invalid/my-bicycle/credits",
      "source": "https://charts.invalid/lark/my-bicycle"
    },
    {
      "kind": "paper",
      "group": "Researchers",
      "handle": "mock_lab",
      "title": "Time on a Reef",
      "context": "Aquatic Review",
      "year": 2022,
      "citations": 73,
      "index": "AquaIndex",
      "asOf": "2024-06-30",
      "roleSource": "https://journal.invalid/time-on-a-reef/authors",
      "source": "https://index.invalid/time-on-a-reef"
    }
  ]
}
```

Use the exact approved `group` label. The `handle` must match a single unprotected follower in that group. One follower can have several distinct credits. Count a title only once even if other followers worked on it.

For each work, read two pieces of evidence. The `roleSource` must establish the contributor’s role in that work. The `source` must support the title and any reported number. Use HTTPS links to the records and keep identity checks, definitions and dates in `private/sources.md`. The software checks the record format and group membership. The researcher still needs to confirm every claim.

## Choose the right comparison

| Kind | Public context and year | Measure |
| --- | --- | --- |
| `film` | Credited role and release year | Optional `grossUSD` in positive whole US dollars. Use worldwide theatrical gross for the film. |
| `song` | Exact chart name, including market where relevant, and chart year | Required `peak` as a positive whole chart position. First place is 1. Record the date of the peak and whether the follower performed, wrote or produced the song in your private notes. |
| `paper` | Publication venue and year | Optional `citations` as a nonnegative integer together with `index`, the citation database. Zero means the index actually reported zero. If unknown, omit both. |

Set `asOf` to the cutoff date of the evidence in YYYY-MM-DD format. Keep titles within 64 characters and context and index names within 38 each. Use accurate short forms where necessary. Exclude personal names, handles and links from those fields.

Only compare **two or more checked works of the same kind** with complete measures and the same cutoff date. Songs must share a chart and papers must share a citation index. The tool orders comparable films and papers by descending measure and songs by ascending peak position. Otherwise it lists the newest work first. Limit any superlative to the set checked. Publication age affects citations and a film’s gross belongs to the production.

A matching `milestones` entry can supply a complementary fact, such as how many weeks a track held its peak. The tool connects it only when one work shares that follower, group and exact `source` URL. If several works share those details or a group repeats the same fact, it leaves the fact separate. Check the [full text draft](RESEARCH.md#review-and-render) for repetition and accidental identification before rendering.


The main graphic can show up to five works in a dedicated list. Longer descriptions or a different closing section can reduce that number. The PDF includes a selection of up to five credits. The long X draft includes all supplied works. Check the final wording against the public records, including whether the follower was a writer, performer, producer, cast member or coauthor.
