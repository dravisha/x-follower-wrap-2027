const test = require("node:test");
const assert = require("node:assert/strict");
const { assess } = require("../evals/chat.cjs");
const comparison =
  "• Writers  15.0% (9) · 3 bios mention published books. Unverified.\nShould I feature writers or switch to actors?";
const draft = "[Header]\nMy wrap\n[Fields]\nWriting · 15.0%\n[Footnote]\nExample data only.";
const post = "Who follows me?\n\nThree writers.";
const reply = {
  opening: "What’s your X handle, and which follower groups should I check?",
  comparison,
  draft: "Please approve this draft.\n" + draft,
  delivery: "> Who follows me?\n>\n> Three writers.",
};
const failures = (edits) =>
  assess({ ...reply, ...edits }, comparison, draft, post)
    .filter((c) => !c.ok)
    .map((c) => c.name);
test("conversation checks catch a lost finding, choice or chart row independently", () => {
  assert.deepEqual(failures({}), []);
  assert.deepEqual(
    failures({ comparison: comparison.replace("3 bios mention published books.", "") }).map(
      (s) => s.split(" ")[0],
    ),
    ["Comparison"],
  );
  assert.deepEqual(failures({ comparison: comparison.split("\n")[0] }), [
    "Asks about the pending choice",
  ]);
  assert.deepEqual(failures({ draft: reply.draft.replace("Writing · 15.0%", "Writing · 16.0%") }), [
    "Shows the complete graphic through the footnote",
  ]);
  assert.deepEqual(failures({ delivery: "Other copy." }), ["Quoted tweet matches the saved post"]);
  assert.equal(failures({ opening: "Please upload a CSV." }).length, 2);
});
