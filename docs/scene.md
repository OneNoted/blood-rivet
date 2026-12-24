# The rivet-2 interchange format

```sh
build/rivet scene examples/arm.riv arm.json --trail swing:70:tool:pen
```

The root object has `format` equal to `rivet-2`. Coordinates and lengths are integers in micrometres, angles are integers in millidegrees. Source lines start at one, all indices at zero. Names follow the model identifier grammar. An application can load the JSON without the source file.

A point is `{"x","y","z"}`. A pose is `{"origin","angle"}`: rotate around Z, round X and Y to micrometres with halves away from zero, then add the origin.

## Model

| Field | Meaning |
| --- | --- |
| design | Name of the design or null |
| inputs | Parameters with name, line and value |
| motors | Name, line, unit (`deg`, `s` or `min`), value, low and high, in thousandths of the unit |
| parts | One record for each definition, also if it is unused |
| instances | Placed parts in source order. A single part without placements gets one at the origin with line null. |
| contacts | Pairs that touch or overlap in this pose: first, second, contact (`touch`, `face`, `side`, `overlap`) and depth, the shared height |
| trail | Only with `--trail`, see below |

## Parts

| Field | Meaning |
| --- | --- |
| name, line, height | Identifier, opening line and extrusion height |
| volume_mm3, grams | Volume in cubic millimetres and mass in grams, null without a material |
| material | Name, density in thousandths of a gram per cubic centimetre and color as `#rrggbb`, or null |
| teeth | Number of teeth, or null for a plain profile |
| datums | Named local frames, each with a name and a pose. The first is the origin. |
| rings | Starts of the rings plus the end of the last one. Ring zero is the outline and runs counterclockwise, holes run clockwise. |
| vertices | Local points: the bottom profile, then the same profile at the top |
| triangles | Outward triangles as vertex indices a, b and c |

## Instances

Each instance has a name, line, part index, `joint`, `drive` and `place`.

`place` is the solved position: a pose, and for linkages the travel along the guide, the residual in micrometres and whether the rail is tangent. A drive multiplies its motor by numerator / denominator, in degrees for each unit of the motor.

The joint says how the pose follows from others, by `kind`. A socket is `{"instance","datum"}`.

* `fixed`: stands `at` a pose.
* `mate`: the datum `local` meets the socket `to`, turned by `twist`.
* `slider`: the datum `local` moves along X of the socket `guide` and keeps the distance `rail.reach` to the socket `pin`. The guide position is x + √(reach² − y²) for the branch `forward` and x − √(reach² − y²) for `backward`, with the pin at (x, y) in the frame of the guide. `rail.low` and `rail.high` are its stops.
* `span`: a bar whose datums `first` and `last` lie on the sockets `source` and `target`.

## Trail

`motor` and `socket` name what moves and what is followed. Each sample has a `frame` with index and input, and the pose of the datum. `bounds` holds the low and high corner of the assembly over all samples. A collision is a run of overlapping samples with first, second, start, end and its largest depth. `affected` counts the samples with any overlap.

With `--gauge`, `gauge` holds first, second, the required `minimum`, the index of the `closest` sample, the number of `failures`, and one reading for each sample: the two closest points, their distance in plan, along Z (`axial`) and together (`gap`), the contact, and whether the gap is `short`.
