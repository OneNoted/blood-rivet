# The studio

The studio shows a model, moves it and changes its dimensions. There are two ways to it:

- [On the web](https://onenoted.github.io/blood-rivet/studio/), with ten examples. Open your own `.riv` file with the button or drop it on the model. It stays on your computer. "Copy link" puts the whole model into the address, so be careful with links to designs that are not public.
- As one file from the command line. It has the engine inside, about 310 KB, and works without a network:

```sh
build/rivet view examples/reducer.riv reducer.html input=30
build/rivet view examples/ram.riv press.html --trail turn:120:rod:mid --gauge carriage:anvil:5
```

The page contains the source of the model. Send a STEP or STL file if you don't want to share it.

## Look

Drag to turn, Shift and drag to move, scroll to zoom, F to fit. On a touch screen use one finger and two fingers. Click a piece to see its volume, mass, holes and position. Isolate it, pull the layers apart, or lower the cut to look inside.

## Change

The dimensions on the right rebuild the model. A value that breaks a rule is refused, with the message of the file. You can also move placed pieces and twist joints. Undo goes back 64 steps.

"Save .riv" writes the text of the model with your changes. STL, STEP and OBJ hold the visible pieces in the pose you see. PNG is the picture.

## Follow and measure

`--trail MOTOR:STEPS:PIECE:DATUM` adds the path of a point over the range of a motor. Click the path to go there. Red points are collisions, and "Fit review" lists them.

`--gauge FIRST:SECOND:GAP` adds a curve of the gap between two pieces. "Closest" goes to the tightest position, "Next failure" to the next one below the gap you require.

Both are measured at the steps you asked for. They hide while a piece is hidden, the model is cut or pulled apart, or another motor has moved, and come back when you undo that.
