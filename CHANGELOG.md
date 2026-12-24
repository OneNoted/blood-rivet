# Changelog

## 0.15.0

- Rivet builds with [Blood](https://blood-lang.org) itself. Programs for Linux and macOS are attached to each release.
- [A website](https://onenoted.github.io/blood-rivet/) with a gear pair, a press, a clock and a handwheel whose files you can edit while they run, and [the studio](https://onenoted.github.io/blood-rivet/studio/) for your own models.
- The page of `rivet view` contains the engine. Changing a dimension there rebuilds the model, and STL and STEP can be saved from it.
- Where an instruction takes an angle, products and quotients are rounded to a thousandth of a degree. A gear can now have 41 teeth.
- `export` replaces `stl`, `bstl`, `obj`, `step`, `cut` and `dxf` and takes the format from the file name. STL is binary unless you add `--ascii`.
- `section` replaces `slice`, and `block` replaces `stock`.
- `--replace` overwrites a file, and only once the new one is complete. `-` reads a model from standard input, or writes a drawing, scene or page to standard output.
- Every command and argument has a help text.
- Lines that start with `#` are comments.
- Assembly sheets drew the extension lines of the height from the wrong edges. They are right now.
- Text STL files in capitals are read, and `-` reads one from standard input.
- `placements` refuses a file that places nothing, like the other reports on assemblies.
- Models beyond 4 MiB and STL files beyond 32 MiB are refused.
- The scene format is `rivet-2`. [It is described here](docs/scene.md).
- The scripts in Python and Node are gone. Most of their checks are Blood tests now. Imports into Blender and printed PDF files are no longer tested.

## Earlier versions

- 0.14.0: clearances measured over the range of a motor, in the program and in the studio.
- 0.13.0: sliders and connecting rods, a press, and stroke diagrams.
- 0.12.0: STEP export with names, colours and materials.
- 0.11.0: nesting on boards, pick lists and full-size sheets.
- 0.10.0: STL inspection, repair and recovery of an editable model.
- 0.9.0: a clock, materials, mass, gear trains, windows and ticks.
- 0.8.0: the studio as one offline HTML file, and JSON scenes.
- 0.7.0: involute gears and mesh checks.
- 0.6.0: assembly sheets with sections, and gaps between pieces.
- 0.5.0: datums, mates, motors, tracks and sweeps.
- 0.4.0: several parts in a file, placements, contacts and OBJ.
- 0.3.0: part drawings, sections, SVG and DXF outlines.
- 0.2.0: circles, capsules, bores, slots and bolt circles.
- 0.1.0: parameters, one outline and STL.
