# Rivet in a web page

`mise run wasm` builds the engine as `build/rivet.wasm`. It has no imports. [viewer/engine.js](../viewer/engine.js) wraps it:

```js
import {Engine} from "./viewer/engine.js";

const engine = await Engine.load(await (await fetch("rivet.wasm")).arrayBuffer());
const source = await (await fetch("gears.riv")).text();

const {scene} = engine.build(source, [{kind: "set", name: "wheelTeeth", value: 60000}]);
const {places, contacts} = engine.pose([1500]);
const step = engine.export("step");
```

- `build(source, changes, {trail, gauge})` returns the source with the changes in it and the solved [scene](scene.md). Lengths are micrometres and angles thousandths of a degree, so 60 teeth are 60000.
- A change is `{kind: "set", name, value}` for a parameter or motor, `{kind: "place", instance, pose}` or `{kind: "twist", instance, angle}`.
- `pose(motors)` moves the model to one value for each motor and returns the places and contacts. A value outside the range of its motor is refused. It takes well under a millisecond for a small assembly.
- `export(format, instances)` returns the bytes of a file: `stl`, `stl_text`, `obj`, `step`, or `dxf` and `svg` for a single part. `instances` is a list of indices. Without it you get everything.

A model that is refused throws `Refused` with `message`, `line` and `instance`. The last good model stays, in the pose it had.

`openStudio(engine, {source, trail, gauge})` from [viewer/studio.js](../viewer/studio.js) runs the whole [studio](studio.md) on the markup of [viewer/frame.html](../viewer/frame.html). A content security policy needs `'wasm-unsafe-eval'` for scripts.

## The raw library

`rivet_open()` returns a session. `rivet_ask(session, address, length)` takes a request as JSON in memory from `blood_alloc` and returns the length of the reply. `rivet_reply(session, address, length)` copies the reply out, and `rivet_close(session)` ends the session. Requests look like `{"ask":"pose","motors":[1500]}`. [wasm/session.blood](../wasm/session.blood) defines all of them.
