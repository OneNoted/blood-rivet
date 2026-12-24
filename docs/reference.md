# Rivet model reference

A .riv file describes a part library and optionally an assembly. New to it? Read [write a part](parts.md) first. The examples include [a fork](../examples/fork.riv), [a pair of gears](../examples/gears.riv) and [a linkage](../examples/ram.riv). Use `rivet check examples/fork.riv` to validate a design. The same reader runs before every export.

Each instruction occupies a line. Lines that start with # are comments. Separate fields with whitespace and keep each expression in a single field. Names start with an ASCII letter, then use letters, digits or underscores, up to 64 characters. They are case sensitive. Square brackets here mark optional fields.

## Inputs

Declare dimensions and materials before the first part.

```text
design NAME
param NAME EXPRESSION
let NAME EXPRESSION
require LEFT OP RIGHT [MESSAGE]
material NAME DENSITY_G_CM3 RRGGBB
```

A design name is optional and fits 24 characters. Expressions can use existing dimensions, decimal literals, parentheses, unary signs and ordinary arithmetic. Use leading zeros in fractions. Write `0.5` for half a millimetre. Each intermediate result must fit the 0.001 grid between −1000 and 1000. For example, `1/3*3` fails where `3/3` succeeds. Where an instruction takes an angle, products and quotients are rounded to the nearest 0.001 degree instead, so `180/41` is accepted there. The expression limit is 256 bytes with up to 32 levels of parentheses or unary signs. Free text after a requirement appears if its comparison fails. Use any of `< <= == != >= >`.

Pass a literal override such as `width=45` or `turn=90` after the positional arguments. Parameters and motors accept overrides. A let binding always follows its inputs.

## Sketches

Open a definition with `part NAME`. Use one exterior, then any number of through cuts. Finish with `extrude HEIGHT`. Each part can specify one declared stock with `use MATERIAL` and add named frames with `datum NAME X Y Z [ANGLE]`. The built-in origin is (0, 0, 0) at zero degrees. A datum can lie outside its solid.

| Exterior | Meaning |
| --- | --- |
| `point X Y` | Three or more consecutive vertices. Closure is automatic. |
| `circle X Y RADIUS FACETS [PHASE]` | Regular polygon with the given circumradius and 3 to 256 sides |
| `capsule X1 Y1 X2 Y2 RADIUS FACETS` | End centers and a total of 4 to 254 arc segments, even |
| `gear X Y MODULE TEETH THIN SEGMENTS [PHASE]` | External 20° involute gear. Use at least 18 teeth and 2 to 16 segments per flank. Thin is total pitch-circle arc removed per tooth. |

| Through cut | Meaning |
| --- | --- |
| `hole` | Begin a cut described by point lines |
| `bore X Y RADIUS FACETS [PHASE]` | Circular hole |
| `slot X1 Y1 X2 Y2 RADIUS FACETS` | Capsule hole |
| `bolts X Y PITCH_RADIUS COUNT HOLE_RADIUS FACETS [ANGLE]` | Equal holes on a bolt circle |
| `windows X Y INNER OUTER COUNT DEGREES SEGMENTS [ANGLE]` | Sector openings with the given angular width and segments per arc |
| `ticks X Y INNER OUTER COUNT RADIUS FACETS [ANGLE]` | Radial slots between the two center radii |

Use millimetres and counterclockwise degrees from positive X. Generated points snap to the micron grid. Each loop must be simple with no repeated end vertex or collinear turns. Holes stay strictly inside the outer loop, disjoint and unnested. The combined budget is 2,048 vertices per part. Stock extends upward from Z zero.

## Assembly

Complete all parts before placing any of them. A later body may use frames from earlier bodies.

```text
place ID PART X Y Z [ANGLE]
mate ID PART LOCAL PARENT REMOTE [ANGLE]
slider ID PART LOCAL GUIDE AXIS TARGET PIN REACH forward|backward LOW HIGH
span ID PART FIRST LAST SOURCE ANCHOR TARGET PIN
```

A placement rotates around local Z then translates. A mate aligns the local datum to the parent's remote datum with optional twist. A slider moves on the X axis of the guide datum and stays the specified planar distance from the target pin. Stops are inclusive. A span connects a pair of pins with a rigid bar. See [sliders and connecting rods](assemblies.md#sliders-and-connecting-rods). The heights of the two pins must match the rod exactly. Their distance may differ by two micrometres, which allows for rounding.

The assembly may have up to 128 instances and 65,536 triangles in total. Every placed vertex must stay inside ±1000 mm on each axis. A pose that collapses or inverts a cap triangle during rounding fails validation. The A4 assembly plate fits twelve items. Use the interactive viewer or STEP for a larger assembly.

## Motion

Declare motors and drives after placement.

```text
motor NAME DEFAULT LOW HIGH [deg|s|min]
drive INSTANCE MOTOR NUMERATOR DENOMINATOR
couple DRIVER FOLLOWER
```

Drive ratios give degrees per input unit with nonzero integer numerator and positive integer denominator. A root turns around its local origin. A mated part turns about its mating datum. A coupled follower runs opposite the driver at the tooth-count ratio. Use gears with equal module and fixed centers. Each shaft needs a single source of motion. A directly constrained slider or span cannot take another drive.

The motor count limit is 32. Sampling divides one range into 1 to 720 intervals and includes both ends. Other motors retain their selected values. [Trail JSON](scene.md) describes the discrete results. Neither sweep nor gauge establishes continuous clearance.

## Export and status

Run `rivet --help` for the command list. Files are never overwritten unless you add `--replace`. A model file has at most 4 MiB, an STL file 32 MiB. `rivet export` takes the format from the file name: .stl, .obj, .step, .dxf or .svg. Use `--part NAME` for local geometry. With placements, STEP, STL and OBJ default to the full assembly and support `--instance NAME`. The page of `rivet view` holds the editable source and the engine that rebuilds it.

| Exit | Meaning |
| --- | --- |
| 0 | Completed successfully |
| 2 | Invalid input, model, geometry or request |
| 3 | File error, including an existing target |
| 4 | Completed inspection with a reported fit, tolerance, orientation or interference problem |

An export can document an interference. Use `clash` on a pose, `sweep` over a range and `gauge` for a specific pair before relying on the fit.
