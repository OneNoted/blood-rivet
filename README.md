# Rivet

A parametric solid modeler for designing parts, assemblies and technical drawings in Blood.

[Model language and limits](docs/reference.md) · [Scene format](docs/scene.md) · [Release notes](docs/releases/)

## Build

Install [mise](https://mise.jdx.dev/) and review [mise.toml](mise.toml). Mise builds the pinned [Transfusion](https://github.com/AfkaraLP/transfusion) interpreter once and shares it between projects.

```sh
mise trust
mise install
mise run test
mise run run -- --help
```

## Follow a slider-crank

```sh
mise run run -- view examples/ram.riv Thistle.html --trail=turn:120:rod:mid
mise run run -- diagram examples/ram.riv cycle.svg turn 360 carriage
mise run run -- plate examples/ram.riv stack.svg y 0
mise run run -- step examples/ram.riv Thistle.step
mise run ram
```

Open Thistle.html and press Play. Select the brass carriage to read its travel, or seek a sampled point along the path of the connecting rod. The [linkage guide](docs/releases/v0.13.0.md) covers finite guides, pin connections, pressure angle and rounding errors.

## Run the clock

```sh
mise run run -- view examples/meridian.riv Meridian.html
mise run run -- train examples/meridian.riv
mise run run -- mass examples/meridian.riv
```

Open Meridian.html and press Play. [Meridian](docs/releases/v0.9.0.md) uses two gear pairs, coaxial hands and a twelve-hour input in minutes. Set 145 for 02:25 or scrub through a revolution. The 23-piece example includes the clock source. The optional `mise run clock` check exercises motion, geometry and mass properties and requires Chromium.

## Open a model offline

```sh
mise run run -- view examples/reducer.riv reducer.html input=30
mise run run -- view examples/arm.riv arm.html lowerStop=-90 --trail=swing:90:tool:pen
```

Open either HTML file in a browser. Orbit the model, edit placements, play the mechanism and save the edited .riv file. Click an interference range in the arm to inspect the two axles. **These HTML files include the model source.** See the [studio guide](docs/releases/v0.8.0.md) and [scene format](docs/scene.md).

## Cut a fork profile

```sh
mise run run -- check examples/fork.riv
mise run run -- stl examples/fork.riv fork.stl
mise run run -- stl examples/fork.riv wide.stl gap=18 stock=5
mise run run -- stock 84 36 6 blank.stl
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

Save as `wedge.riv` and run `mise run run -- stl wedge.riv wedge.stl width=40`. Every instruction takes one line. Blank lines are optional.

* `param NAME EXPR` declares a dimension with a default. Parameters and motors accept command-line overrides.
* `let NAME EXPR` derives a value. Names start with an ASCII letter and contain up to 64 letters, digits or underscores. Define each name once before use.
* `require LEFT OP RIGHT MESSAGE` checks a relation. Use `<`, `<=`, `>`, `>=`, `==` or `!=`. Separate the operator with spaces. The message is optional.
* `part NAME` starts a single profile. Add 3 to 2,048 `point X Y` lines in boundary order, then `extrude HEIGHT`. The final edge closes automatically. Do not repeat the first point.

Write expressions without spaces. Decimal values, names, parentheses and `+`, `-`, `*`, `/` are supported. Each arithmetic step must stay between -1000 and 1000 and land on the 0.001 grid. Choose the order of operations accordingly. Coordinates and heights are millimetres. Extrusion starts at Z zero and goes upward.

[The first release](docs/releases/v0.1.0.md) covers the geometry checks and limitations.

## Drill a pattern or cut a slot

```sh
mise run run -- stl examples/flange.riv flange.stl pitch=24 drill=4
mise run run -- stl examples/adjuster.riv arm.stl length=102 slotRadius=4
```

The [profile guide](docs/releases/v0.2.0.md) covers faceted circles, capsules, polygon holes, bores, slots and radial bolt patterns. The examples use radii throughout.

## Draw, section and cut

```sh
mise run run -- draw examples/flange.riv flange-sheet.svg
mise run run -- section examples/flange.riv y 0
mise run run -- cut examples/adjuster.riv arm.svg
mise run run -- dxf examples/adjuster.riv arm.dxf
```

The [drawing guide](docs/releases/v0.3.0.md) covers the A4 plan and section, CSV intervals and actual-size profiles. The optional `mise run drawings` check uses rsvg-convert, qpdf and pdftotext to inspect a vector print.

## Verify the mesh

```sh
mise run proof
mise run blender
```

The Python check reads the generated triangle files, pairs edges in opposite directions and compares signed volume against a separate stock calculation. The optional second check requires Blender with its STL importer on PATH. It runs headlessly with factory settings. No reference meshes or third-party packages are required.

## Assemble and inspect

```sh
mise run run -- bom examples/indicator.riv
mise run run -- clash examples/indicator.riv angle=125
mise run run -- obj examples/indicator.riv indicator.obj angle=125
mise run run -- stl examples/indicator.riv hand.stl --part=hand
mise run assembly
```

The [assembly guide](docs/releases/v0.4.0.md) covers placement, selection and clearance checks. The indicator has five named objects including two copies of the same washer. The Blender check also imports the OBJ assembly with Y forward and Z up.

## Trace a mechanism

```sh
mise run run -- datums examples/arm.riv swing=35
mise run run -- track examples/arm.riv swing 70 tool pen
mise run run -- sweep examples/arm.riv swing 70
mise run motion
```

The [motion guide](docs/releases/v0.5.0.md) uses named datums to constrain a drafting arm. Three signed drives keep the pen orientation fixed. Extending the travel beyond its stops demonstrates the difference between checking the limits and checking the whole path.

## Print the assembled stack

```sh
mise run run -- plate examples/indicator.riv indicator.svg y 0
mise run run -- slice examples/indicator.riv y 0
mise run run -- gap examples/indicator.riv pointer axle
mise run plates
```

The [inspection guide](docs/releases/v0.6.0.md) covers A4 assembly sections and minimum gaps. The optional plates check uses rsvg-convert, qpdf and pdftotext and intersects the exported OBJ meshes independently.

## Build a reduction gear

```sh
mise run run -- mesh examples/reducer.riv primary secondary
mise run run -- plate examples/reducer.riv gears.svg y 0 input=32
mise run run -- obj examples/reducer.riv gears.obj input=32
mise run gears
```

The [gear guide](docs/releases/v0.7.0.md) covers external involute gears, thinning and fit diagnostics. The 2,048-point combined contour limit supersedes the earlier limits on hand-built outlines and holes. The circle and capsule facet limits still apply.

## Repair a mesh and edit its stock

```sh
mise run run -- bstl examples/flange.riv plate.stl
mise run run -- inspect plate.stl
mise run run -- orient plate.stl outward.stl
mise run run -- recover outward.stl stock.riv
mise run run -- view stock.riv thicker.html stock1=7
mise run stl
```

The [STL guide](docs/releases/v0.10.0.md) covers ASCII and binary imports, normal diagnostics and reconstruction. Recovery targets vertical extrusions with planar caps. Keep the original model when available because STL carries no parametric design history.

## Cut a batch from sheet stock

```sh
mise run run -- nest examples/reducer.riv 270 145 2 4 --sets=3
mise run run -- map examples/reducer.riv pick.svg 1 270 145 2 4 --sets=3
mise run run -- sheet examples/reducer.riv cut.dxf 1 270 145 2 4 --sets=3
mise run layout
```

All six gears fit on one sheet. The [nesting guide](docs/releases/v0.11.0.md) covers margin and spacing, stock groups, grain direction and printing the pick list. Use `sheet` for full-scale paths and `map` for the annotated A4 key.

## Move a design into another CAD system

```sh
mise run run -- step examples/meridian.riv clock.step time=610
mise run run -- step examples/meridian.riv wheel.step --part=hourWheel
mise run run -- step examples/meridian.riv position.step --instance=hours
mise run step
```

[STEP export](docs/releases/v0.12.0.md) writes planar solids with named occurrences, local validation properties and optional material data. The optional verification task needs Open CASCADE’s DRAWEXE with MODELING and XDE.

## Check a running clearance

```sh
mise run run -- gauge examples/ram.riv turn 120 carriage anvil 4
mise run run -- view examples/ram.riv review.html turn=0 --trail=turn:120:rod:mid --gauge=carriage:anvil:5
mise run gauges
```

The [clearance guide](docs/releases/v0.14.0.md) explains why the first run passes and the second shows a shortfall at full extension. Select Closest or Next failure to see the measured points in the model.
