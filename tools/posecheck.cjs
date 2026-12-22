const fs = require("node:fs");
const assert = require("node:assert/strict");
const [sceneFile, sourceFile, objFile, draftFile, editedFile] = process.argv.slice(2);
const scene = JSON.parse(fs.readFileSync(sceneFile, "utf8"));
const source = fs.readFileSync(sourceFile, "utf8");
const doc = new Assembly(scene);
const initial = bodyOBJ(doc.bodies);
assert.equal(doc.error, undefined);
assert.equal(initial, fs.readFileSync(objFile, "utf8"));
for (const body of doc.bodies) {
    assert.equal(JSON.stringify(body.pose), JSON.stringify(body.item.pose));
}
doc.edit(0, 0, 5123);
doc.edit(0, 3, -32175);
if (scene.instances[1]?.mate) doc.edit(1, 0, 23650);
if (scene.motors.length) {
    const before = structuredClone(doc.state);
    doc.move(0, 18250);
    doc.remember(before);
}
const moved = bodyOBJ(doc.bodies);
const draft = editedText(scene, doc.state, source);
assert.notEqual(initial, moved);
assert.notEqual(source, draft);
fs.writeFileSync(draftFile, draft);
fs.writeFileSync(editedFile, moved);
while (doc.undoStack.length) doc.step(false);
assert.equal(initial, bodyOBJ(doc.bodies));
while (doc.redoStack.length) doc.step(true);
assert.equal(moved, bodyOBJ(doc.bodies));
doc.reset();
assert.equal(initial, bodyOBJ(doc.bodies));
assert.throws(() => doc.edit(0, 0, 1000001));
