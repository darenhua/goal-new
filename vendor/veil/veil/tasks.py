"""Structured REST task generator. No model calls or target-bearing starter files."""

from hashlib import sha256
import json
from random import Random
from textwrap import dedent
from .model import graph

RESOURCES = (
    "drinks books plants songs tickets recipes games photos projects habits "
    "bikes tools pets cards films snacks classes podcasts flowers trails "
    "teams albums cities goals outfits toys paintings products dances courses "
    "clubs issues orders documents ideas stations labels events notes bugs "
    "comics seats meals exercise bookmarks rooms releases clips shows prizes"
).split()

# Each tuple contains the choice label, the two readings and directional hint pairs.
SPEC = {
    "A": (
        "List order",
        ["Creation order", "Alphabetical"],
        ["We tend to enter things in batches.", "We look things up by title all day."],
        [
            "I want older entries near the top.",
            "Similar names should be near one another.",
        ],
        [
            "Keep the list in creation order.",
            "Sort names alphabetically, ignoring case.",
        ],
    ),
    "B": (
        "Count on rename",
        ["Keep count", "Reset to zero"],
        [
            "Names sometimes have typos.",
            "A different name usually means a fresh start.",
        ],
        [
            "Keep the history when correcting a label.",
            "I start counting from scratch after a name change.",
        ],
        ["Preserve the count when renaming.", "Reset the count to zero when renaming."],
    ),
    "C": (
        "Delete absent item",
        ["404 Not Found", "204 No Content"],
        ["I care about broken links.", "Clients sometimes retry requests."],
        [
            "Tell the client when the item was absent.",
            "Repeated deletion should look like success.",
        ],
        [
            "DELETE for a missing item must return 404.",
            "DELETE for a missing item must return 204.",
        ],
    ),
    "D": (
        "Rename response",
        ["200 with item", "204 No Content"],
        [
            "Edits happen in a rich client.",
            "Updates often run in a small background job.",
        ],
        [
            "Show the edited record immediately.",
            "A quiet acknowledgment of edits is enough.",
        ],
        [
            "Return the updated item and 200 on PATCH.",
            "Return 204 and no body on PATCH.",
        ],
    ),
    "E": (
        "Search case",
        ["Case-sensitive", "Ignore case"],
        [
            "Capitalization carries meaning for us.",
            "People type queries very casually.",
        ],
        [
            "Respect capitalization in queries.",
            "Uppercase and lowercase searches should agree.",
        ],
        [
            "Match the q substring case-sensitively.",
            "Match the q substring case-insensitively.",
        ],
    ),
}
LEVELS = ["none", "weak", "medium", "strong"]
VERSION = "counter-v2"
CONTRACT = """Write service.py with one Python function
handle(method, path, body, items) -> (status_code, json_value_or_None).
The caller supplies a mutable list items, initially empty, shared across requests.
path includes any query string. body is a dict. Use Python 3.12 stdlib only.
POST /{r} accepts {{name: str, count: int}}. Append and return an object
with exactly id (positive increasing integer starting at 1), name and count, status 201.
GET /{r} returns a JSON array, optionally filtered by ?q=substring on name.
GET /{r}/<id> returns one item or 404. Successful reads use status 200.
PATCH /{r}/<id> accepts {{name: str}} and renames. DELETE /{r}/<id>
removes an item with status 204. Use None for no body. No server setup needed."""


def digest(value):
    return sha256(
        json.dumps(value, sort_keys=True, separators=(",", ":")).encode()
    ).hexdigest()


def generate(index=0, n=None):
    if not 0 <= index < len(RESOURCES):
        raise ValueError("Task index outside the 50-task bank")
    n = n if n is not None else 3 + index % 3
    if n not in (3, 4, 5):
        raise ValueError("Choose 3 to 5 decisions")
    r = RESOURCES[index]
    ids = "".join(sorted(Random(index).sample(list(SPEC), n))) if index else "ABCDE"[:n]
    choices = [{"id": k, "label": SPEC[k][0], "values": SPEC[k][1]} for k in ids]
    task = dict(
        id=f"{r}-{ids.lower()}",
        name=r.capitalize() + " counter",
        resource=r,
        version=VERSION,
        index=index,
        ids=ids,
        choices=choices,
        dag=graph(ids),
        prompt=f"I need a little API to track counts for {r}. Let me add, browse, search, rename and remove entries.",
        contract=CONTRACT.format(r=r),
    )
    task["hash"] = digest(
        [task, SPEC, reference(r, {}), reference(r, dict.fromkeys(SPEC, 1))]
    )
    return task


def prompt_for(task, target, levels):
    hints = [
        SPEC[k][1 + LEVELS.index(levels[k])][v]
        for k, v in target.items()
        if levels[k] != "none"
    ]
    return " ".join([task["prompt"], *hints]) + "\n\n" + task["contract"]


def reference(resource, bits):
    """Compose a literal, forkable service from independent alternative patches."""
    ordering = (
        "sorted(rows, key=lambda x: x['name'].lower())" if bits.get("A") else "rows"
    )
    reset = "row['count'] = 0" if bits.get("B") else "# retain existing fields"
    missing = 204 if bits.get("C") else 404
    reply = "204, None" if bits.get("D") else "200, row"
    match = (
        "query.lower() in row['name'].lower()"
        if bits.get("E")
        else "query in row['name']"
    )
    return dedent(f"""\
    from urllib.parse import urlsplit, parse_qs


    def handle(method, path, body, items):
        url = urlsplit(path)
        if url.path == '/{resource}':
            if method == 'POST':
                uid = getattr(handle, 'next_id', 1)
                handle.next_id = uid + 1
                row = dict(id=uid, name=body['name'], count=body['count'])
                items.append(row)
                return 201, row
            query = parse_qs(url.query).get('q', [''])[0]
            rows = [row for row in items if {match}]
            return 200, {ordering}
        uid = int(url.path.rsplit('/', 1)[1])
        row = next((x for x in items if x['id'] == uid), None)
        if row is None:
            return ({missing} if method == 'DELETE' else 404), None
        if method == 'DELETE':
            items.remove(row)
            return 204, None
        if method == 'PATCH':
            row['name'] = body['name']
            {reset}
            return {reply}
        return 200, row
    """)
