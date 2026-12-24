# Rivet

Rivet is parametric CAD in a text file: write solid parts, gears and moving assemblies as a few lines, check that they fit, and export STL, STEP, DXF and drawings.

**[Try it live](https://onenoted.github.io/blood-rivet/)** | [Guides](docs/README.md) | [Releases](https://github.com/OneNoted/blood-rivet/releases) | [![CI](https://github.com/OneNoted/blood-rivet/actions/workflows/ci.yml/badge.svg)](https://github.com/OneNoted/blood-rivet/actions/workflows/ci.yml)

[![A steel pinion driving a brass wheel, the distance between their shafts drawn above them, and the text file they are built from](docs/rivet.webp)](https://onenoted.github.io/blood-rivet/)

The gears turn, and changing the number of teeth rebuilds them. [Try it](https://onenoted.github.io/blood-rivet/).

## What you can do with it

- **Make a part that keeps its proportions.** Name a dimension, derive others from it, and write down what must hold. [Write a part](docs/parts.md)
- **Mesh gears and build trains.** `rivet mesh` checks involute teeth for contact ratio, backlash and phase. [Gears](docs/gears.md), and a [clock with 23 pieces](https://onenoted.github.io/blood-rivet/studio/#meridian)
- **Find out where a mechanism gets tight.** `rivet gauge` measures a gap over the whole range of a motor. [Check the fit](docs/fit.md), or see it [on a press](https://onenoted.github.io/blood-rivet/studio/#ram)
- **Print it, cut it, or pass it on.** STL for printers, STEP for other CAD programs, DXF and SVG for laser cutters, OBJ for renderers. [Files](docs/files.md)
- **Draw it.** A4 sheets with dimensions and sections, and cutting plans for many parts on a board. [Drawings and boards](docs/drawings.md)
- **Send somebody the model.** `rivet view` writes one HTML file in which they can turn it, run it and change its dimensions, without a network. [The studio](docs/studio.md)

## Install

The [browser version](https://onenoted.github.io/blood-rivet/) needs nothing.

For the command line, take `rivet-linux-x86_64.tar.gz`, `rivet-linux-arm64.tar.gz` or `rivet-macos-arm64.tar.gz` from the [latest release](https://github.com/OneNoted/blood-rivet/releases/latest), unpack it and run `rivet/rivet --help`.

Or build it with Clang and [Blood](https://blood-lang.org):

```sh
curl -fsSLO https://github.com/anomalyco/blood/raw/HEAD/tools/install/install.sh && sh install.sh
export PATH="$HOME/.blood/bin:$PATH"
git clone https://github.com/OneNoted/blood-rivet
cd blood-rivet
mkdir -p build && blood build -o build/rivet
```

## A first session

[gears.riv](examples/gears.riv) is the pair above. These lines make the wheel:

```text
part wheel
use brass
gear 0 0 module wheelTeeth slack 6
bore 0 0 5 32
windows 0 0 11 rim spokes 360/spokes-16 24
extrude thickness
```

Ask for another number of teeth, and everything that depends on it follows:

```console
$ build/rivet mesh examples/gears.riv first second wheelTeeth=61
driver=first follower=second ratio=-20/61
center_mm=81.000000 nominal_mm=81.000000
working_pressure_deg=20.000000 contact_ratio=1.672060
backlash_mm=0.240000 phase_error_mm=0.000192
root_clearance_mm=0.500000 face_width_mm=8.000 contact=apart
$ build/rivet export examples/gears.riv gears.step wheelTeeth=61
Saved gears.step
```

Too few teeth, and the file says why not:

```console
$ build/rivet check examples/gears.riv wheelTeeth=20
rivet: examples/gears.riv: line 10: Leave room for the spokes (13.500 > 14.000)
```

Does the press keep 5 mm between the ram and the anvil? The exit status answers in a script:

```console
$ build/rivet gauge examples/ram.riv turn 120 carriage anvil 5 > gaps.csv || echo "status $?"
status 4
$ grep -c fail gaps.csv
12
```

Then look at it, with the path of the rod and the curve of the gap:

```sh
build/rivet view examples/ram.riv press.html --trail turn:120:rod:mid --gauge carriage:anvil:5
```

## How it works

Coordinates are whole micrometres. Whether pieces touch or overlap is decided with integers, and a calculation that would fall between two steps of the grid is refused instead of rounded. Every part is triangulated, extruded and then checked as a closed solid.

| Folder | What is in it |
| --- | --- |
| [engine/](engine) | Language, geometry, joints, gears, motion, nesting, drawings and file formats |
| [cli/](cli) | The commands, and the offline page |
| [wasm/](wasm) | The engine as a WebAssembly library with four calls and no imports |
| [viewer/](viewer) | The studio in plain JavaScript, with its own rasterizer on a 2D canvas |
| [site/](site) | The website |

If you read Blood, start with [statement.blood](engine/language/statement.blood), where one enum holds the 26 instructions and their help, and [frames.blood](engine/motion/frames.blood), where every motion runs through one function that takes a closure. Failures are one [enum](engine/error.blood) that carries line, part and piece. No function of the engine has a `needs` row, so none of them touches files, clock or network, and the compiler checks that. The arguments and help texts of the program are derived from [an enum of commands](cli/command.blood).

With [mise](https://mise.jdx.dev), `mise run test` runs the tests, `mise run site` builds the website, and `mise run oracle` compares STEP files with Open CASCADE.

## Limits

- Every part is a flat outline pulled straight up. There are no fillets, no turned shapes and no holes from the side.
- Circles are polygons with as many sides as you ask for, also in STEP and DXF.
- Motion is checked at up to 721 positions in a run, not between them.
- An assembly has at most 128 pieces and stays within 1000 mm of the origin on each axis.
- Strength, friction and tolerances are not calculated.
- Blood is pre-alpha, so the language and this program will change.

## More

The [reference](docs/reference.md) has every instruction and limit, and the [changelog](CHANGELOG.md) says what changed.

[Fulcrum](https://github.com/OneNoted/blood-fulcrum) simulates machines with springs, collisions and motors. [Etch](https://github.com/OneNoted/blood-etch) lays out circuit boards from a text file. Both belong to a [collection of programs in Blood](https://github.com/OneNoted/blood-transfusions-boogaloo).
