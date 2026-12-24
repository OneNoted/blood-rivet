# Put parts together

A file can hold several parts. Below the last one, say where copies of them stand.

## Placements

```text
place face dial 0 0 0
place lower washer 0 0 baseStock
place pointer hand 0 0 baseStock+washerStock angle
```

Each line names a copy, its part, a position and an optional angle in degrees. The copy turns around its own origin, then moves.

```sh
build/rivet placements examples/indicator.riv angle=75
build/rivet bom examples/indicator.riv
```

`bom` lists the parts with their quantities, sizes and volumes.

## Joints

It is easier to say which points meet. `datum NAME X Y Z [ANGLE]` inside a part names a point with a direction. Every part has `origin`. Then `mate` puts a datum of the new copy on a datum of a copy that already stands:

```text
mate upper link joint table shoulder shoulder
```

This is a copy `upper` of the part `link`. Its datum `joint` meets the datum `shoulder` of `table`, turned by the angle `shoulder`. If you change the length of a link, everything attached to it follows.

## Motors

```text
motor swing 0 lowerStop 90
drive upper swing 1 1
drive lower swing -2 1
```

A motor has a value now, a lowest and a highest one, in degrees unless you add `s` or `min`. `drive` turns a copy by a multiple of it, here once forwards and twice backwards. A motor is set like a dimension:

```sh
build/rivet datums examples/arm.riv swing=35
build/rivet track examples/arm.riv swing 70 tool pen
```

`track` follows a datum over the range of a motor, here in 70 steps, and writes its path as CSV.

## Sliders and connecting rods

[ram.riv](../examples/ram.riv) is a press. A pin on a wheel moves a rod, and the rod pushes a ram along a guide:

```text
slider carriage ram wrist bedplate axis flywheel crank centers forward 52 91
span rod pitman origin wrist flywheel crank carriage wrist
```

The datum `wrist` of the carriage stays on the X axis of `bedplate.axis`, at the distance `centers` from the pin `flywheel.crank`. A circle meets the axis twice: `forward` takes the point farther along, `backward` the other one. The last two numbers are the stops. `span` then lays a bar between the two pins.

```sh
build/rivet stroke examples/ram.riv turn 12
```

`stroke` lists the travel, the distance to both stops, the pressure angle of the rod, and the error that rounding to the grid leaves at the pins, in micrometres. Chains that close in other ways than these two are not solved.
