# Write a part

A model is a text file with one instruction on each line. Save this as `wedge.riv`:

```text
param width 36
param stock 4
let half width/2
require width > 12 Leave metal around the hole

part wedge
point -half 0
point half 0
point 0 24
bore 0 8 3 32
extrude stock
```

```console
$ build/rivet check wedge.riv
param width=36.000
param stock=4.000
part wedge height_mm=4.000 vertices=70 edges=210 holes=1 triangles=140 profile_mm2=403.9093000 volume_mm3=1615.6372000000
$ build/rivet check wedge.riv width=10
rivet: wedge.riv: line 4: Leave metal around the hole (10.000 > 12.000)
```

Values after the file name replace the defaults. They work with every command that reads a model.

## Dimensions

`param` names a dimension and gives it a default. `let` derives a value from names that stand above it. `require` compares two expressions, and the text after them is what the user of your part reads when the comparison fails.

Lengths are millimetres. Coordinates are stored as whole micrometres, so each step of a calculation has to land on a multiple of 0.001. `3.001/2` does not, and Rivet refuses it instead of moving an edge without telling you. Angles are rounded to the nearest thousandth of a degree, so `360/7` is fine as an angle.

Write expressions without spaces: `module*(pinionTeeth+wheelTeeth)/2`.

## Outlines

After `part NAME` comes one closed outline:

- `point X Y`, three or more in order around the edge. The last one joins the first.
- `circle X Y RADIUS FACETS`. With six facets it is a hexagon. The radius reaches the corners.
- `capsule X1 Y1 X2 Y2 RADIUS FACETS`, two round ends joined by straight sides.
- `gear`, see [gears](gears.md).

## Cuts

Cuts go through the whole thickness. They have to lie inside the outline and must not touch each other.

- `bore` and `slot` take the same numbers as `circle` and `capsule`.
- `hole` starts a cut of any shape. Its `point` lines follow.
- `bolts X Y PITCH_RADIUS COUNT HOLE_RADIUS FACETS` spreads equal holes on a circle.
- `windows X Y INNER OUTER COUNT DEGREES SEGMENTS` cuts sectors and leaves spokes.
- `ticks X Y INNER OUTER COUNT RADIUS FACETS` cuts rounded radial slots, such as the marks of a dial.

`extrude HEIGHT` ends the part and pulls it up from Z zero. [handwheel.riv](../examples/handwheel.riv), [flange.riv](../examples/flange.riv) and [adjuster.riv](../examples/adjuster.riv) show most of these.

## What is checked

Rivet refuses outlines that cross or touch themselves, corners on a straight line, holes that meet, and dimensions beyond 1000 mm. After the part is split into triangles, it counts edges and holes: every edge has two sides, and there are as many holes as you drew. What passes is a closed solid. Whether it is strong enough is up to you.

A circle is a polygon, so between two corners a bore is slightly narrower than its radius says. With radius 3 and 32 facets the difference is 0.014 mm. Use more facets where that matters.
