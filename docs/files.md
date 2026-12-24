# Files for other programs

`export` takes the format from the file name. It never replaces a file unless you add `--replace`, and then only once the new one is complete.

```sh
build/rivet export examples/gears.riv gears.stl
build/rivet export examples/gears.riv gears.obj time=2
build/rivet export examples/meridian.riv clock.step time=610
build/rivet export examples/meridian.riv wheel.step --part hourWheel
build/rivet export examples/meridian.riv hand.step --instance hours time=610
```

`--part` takes one part at its own origin, `--instance` one piece where it stands. Without either you get the whole assembly. DXF and SVG are described in [drawings and boards](drawings.md).

## STL

Binary, or text with `--ascii`. STL has no unit: choose millimetres when you import it. It has no names either. Pieces that touch may be joined by the program that reads them, so export them one by one for printing.

## STEP

One solid for each part, each piece a named copy of it at its place. Walls and caps are planes, holes belong to the caps, and names, colours, materials and densities are included. The file also states the volume, area and centre of each solid, so that the other program can check what it read. The date in the header is constant: the same model gives the same bytes.

Circles stay polygons. `mise run oracle` opens the files with Open CASCADE and compares volumes and positions. It needs Python and DRAWEXE.

## OBJ

Each piece is an object with its name and its own vertices.

## From STL back to a model

```sh
build/rivet export examples/flange.riv plate.stl
build/rivet inspect plate.stl
build/rivet orient plate.stl outward.stl
build/rivet recover outward.stl blank.riv
build/rivet check blank.riv stock1=7
```

`inspect` reads text and binary files, joins corners on a grid of 0.001 mm, and reports closed shells, holes, area and volume. It takes up to 65,536 triangles, and `-` instead of a name reads standard input. A negative volume means that a shell is inside out. The exit status is 4 if triangles face the wrong way.

`orient` turns all triangles outwards. It fills no gaps and removes no overlaps.

`recover` rebuilds an editable model with a thickness parameter for each body: `stock1`, `stock2` and so on. It works for upright prisms, with two flat ends and vertical walls, and refuses the rest. The outline comes back as points. Which of them were circles or parameters is not in an STL file.
