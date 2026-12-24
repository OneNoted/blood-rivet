# Rivet

A parametric solid modeler for designing parts, assemblies and technical drawings in Blood.

[Model language and limits](docs/reference.md) · [Scene format](docs/scene.md) · [Release notes](docs/releases/)

## Build

Install [Blood](https://blood-lang.org), then:

```sh
mkdir -p build
blood build -o build/rivet
build/rivet --help
```

## Follow a slider-crank

```sh
build/rivet view examples/ram.riv Thistle.html --trail=turn:120:rod:mid
build/rivet diagram examples/ram.riv cycle.svg turn 360 carriage
build/rivet plate examples/ram.riv stack.svg y 0
build/rivet export examples/ram.riv Thistle.step
```

Open Thistle.html and press Play. Select the brass carriage to read its travel, or seek a sampled point along the path of the connecting rod. The [linkage guide](docs/releases/v0.13.0.md) covers finite guides, pin connections, pressure angle and rounding errors.

## Run the clock

```sh
build/rivet view examples/meridian.riv Meridian.html
build/rivet train examples/meridian.riv
build/rivet mass examples/meridian.riv
```

Open Meridian.html and press Play. [Meridian](docs/releases/v0.9.0.md) uses two gear pairs, coaxial hands and a twelve-hour input in minutes. Set 145 for 02:25 or scrub through a revolution. The 23-piece example includes the clock source.

## Open a model offline

```sh
build/rivet view examples/reducer.riv reducer.html input=30
build/rivet view examples/arm.riv arm.html lowerStop=-90 --trail=swing:90:tool:pen
```

Open either HTML file in a browser. Orbit the model, edit placements, play the mechanism and save the edited .riv file. Click an interference range in the arm to inspect the two axles. **These HTML files include the model source.** See the [studio guide](docs/releases/v0.8.0.md) and [scene format](docs/scene.md).

## Cut a fork profile

```sh
build/rivet check examples/fork.riv
build/rivet export examples/fork.riv fork.stl
build/rivet export examples/fork.riv wide.stl gap=18 stock=5
build/rivet block 84 36 6
```

Open the STL in a mesh viewer or slicer using millimetres. Choose a new filename for each export. The fork should measure 84 by 36 by 6 mm with a 14 mm opening. The wider version keeps the outer width and has a 5 mm thickness.

## Write a part

```text
param width 36
param stock 4
let half width/2
require width > 0 Use a positive width

part wedge
point -half 0
point half 0
point 0 24
extrude stock
```

Save as `wedge.riv` and run `build/rivet export wedge.riv wedge.stl width=40`. Every instruction takes one line. Blank lines and lines that start with # are skipped.

* `param NAME EXPR` declares a dimension with a default. Parameters and motors accept command-line overrides.
* `let NAME EXPR` derives a value. Names start with an ASCII letter and contain up to 64 letters, digits or underscores. Define each name once before use.
* `require LEFT OP RIGHT MESSAGE` checks a relation. Use `<`, `<=`, `>`, `>=`, `==` or `!=`. Separate the operator with spaces. The message is optional.
* `part NAME` starts a single profile. Add 3 to 2,048 `point X Y` lines in boundary order, then `extrude HEIGHT`. The final edge closes automatically. Do not repeat the first point.

Write expressions without spaces. Decimal values, names, parentheses and `+`, `-`, `*`, `/` are supported. Each arithmetic step must stay between -1000 and 1000 and land on the 0.001 grid. Choose the order of operations accordingly. Coordinates and heights are millimetres. Extrusion starts at Z zero and goes upward.

[The first release](docs/releases/v0.1.0.md) covers the geometry checks and limitations.

## Drill a pattern or cut a slot

```sh
build/rivet export examples/flange.riv flange.stl pitch=24 drill=4
build/rivet export examples/adjuster.riv arm.stl length=102 slotRadius=4
```

The [profile guide](docs/releases/v0.2.0.md) covers faceted circles, capsules, polygon holes, bores, slots and radial bolt patterns. The examples use radii throughout.

## Draw, section and cut

```sh
build/rivet draw examples/flange.riv flange-sheet.svg
build/rivet section examples/flange.riv y 0
build/rivet export examples/adjuster.riv arm.svg
build/rivet export examples/adjuster.riv arm.dxf
```

The [drawing guide](docs/releases/v0.3.0.md) covers the A4 plan and section, CSV intervals and actual-size profiles.

## Check it

```sh
blood test
mise run test-module
mise run test-page
mise run oracle
```

The last three are optional. They compare the browser library with the program (Node), use exported pages in Chromium, and measure STEP files with Open CASCADE's DRAWEXE.

## Assemble and inspect

```sh
build/rivet bom examples/indicator.riv
build/rivet clash examples/indicator.riv angle=125
build/rivet export examples/indicator.riv indicator.obj angle=125
build/rivet export examples/indicator.riv hand.stl --part=hand
```

The [assembly guide](docs/releases/v0.4.0.md) covers placement, selection and clearance checks. The indicator has five named objects including two copies of the same washer.

## Trace a mechanism

```sh
build/rivet datums examples/arm.riv swing=35
build/rivet track examples/arm.riv swing 70 tool pen
build/rivet sweep examples/arm.riv swing 70
```

The [motion guide](docs/releases/v0.5.0.md) uses named datums to constrain a drafting arm. Three signed drives keep the pen orientation fixed. Extending the travel beyond its stops demonstrates the difference between checking the limits and checking the whole path.

## Print the assembled stack

```sh
build/rivet plate examples/indicator.riv indicator.svg y 0
build/rivet section examples/indicator.riv y 0
build/rivet gap examples/indicator.riv pointer axle
```

The [inspection guide](docs/releases/v0.6.0.md) covers A4 assembly sections and minimum gaps.

## Build a reduction gear

```sh
build/rivet mesh examples/reducer.riv primary secondary
build/rivet plate examples/reducer.riv gears.svg y 0 input=32
build/rivet export examples/reducer.riv gears.obj input=32
```

The [gear guide](docs/releases/v0.7.0.md) covers external involute gears, thinning and fit diagnostics. The 2,048-point combined contour limit supersedes the earlier limits on hand-built outlines and holes. The circle and capsule facet limits still apply.

## Repair a mesh and edit its stock

```sh
build/rivet export examples/flange.riv plate.stl
build/rivet inspect plate.stl
build/rivet orient plate.stl outward.stl
build/rivet recover outward.stl stock.riv
build/rivet view stock.riv thicker.html stock1=7
```

The [STL guide](docs/releases/v0.10.0.md) covers ASCII and binary imports, normal diagnostics and reconstruction. Recovery targets vertical extrusions with planar caps. Keep the original model when available because STL carries no parametric design history.

## Cut a batch from sheet stock

```sh
build/rivet nest examples/reducer.riv 270 145 2 4 --sets=3
build/rivet map examples/reducer.riv pick.svg 1 270 145 2 4 --sets=3
build/rivet sheet examples/reducer.riv cut.dxf 1 270 145 2 4 --sets=3
```

All six gears fit on one sheet. The [nesting guide](docs/releases/v0.11.0.md) covers margin and spacing, stock groups, grain direction and printing the pick list. Use `sheet` for full-scale paths and `map` for the annotated A4 key.

## Move a design into another CAD system

```sh
build/rivet export examples/meridian.riv clock.step time=610
build/rivet export examples/meridian.riv wheel.step --part=hourWheel
build/rivet export examples/meridian.riv position.step --instance=hours
```

[STEP export](docs/releases/v0.12.0.md) writes planar solids with named occurrences, local validation properties and optional material data. `mise run oracle` measures the files with Open CASCADE.

## Check a running clearance

```sh
build/rivet gauge examples/ram.riv turn 120 carriage anvil 4
build/rivet view examples/ram.riv review.html turn=0 --trail=turn:120:rod:mid --gauge=carriage:anvil:5
```

The [clearance guide](docs/releases/v0.14.0.md) explains why the first run passes and the second shows a shortfall at full extension. Select Closest or Next failure to see the measured points in the model.
