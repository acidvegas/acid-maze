// acid-maze - Developed by acidvegas in JavaScript (https://github.com/acidvegas)
// replay.js

/* acid-maze server side replay for QuickJS.
 * Usage: qjs --std replay.js < run.json   (run.json = {mode, seed, twists, inputs: [[dir, count], ...]})
 * Prints {score, level, ticks, over} as JSON. */

const here = scriptArgs[0].replace(/[^/]*$/, '');
std.evalScript(std.loadFile(here + 'static/core.js'));
const run = JSON.parse(std.in.readAsString());
const result = globalThis.MazeCore.replay({ mode: run.mode, seed: run.seed, twists: run.twists || '' }, run.inputs);
print(JSON.stringify(result));
