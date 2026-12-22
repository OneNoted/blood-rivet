# The rivet-1 interchange format

```sh
mise run run -- scene examples/arm.riv arm.json --trail=swing:70:tool:pen
```

The root object has `format` equal to `rivet-1` and `units` equal to `["um","mdeg"]`. Coordinates, lengths and angles are integers in micrometres and millidegrees. Source lines start at one. All other indices start at zero. Names follow the model identifier grammar. An application can load the JSON without access to the source file.

## Parts

The `parts` array has an object per definition, including any unused parts. Use the following fields to rebuild each solid.

| Field | Meaning |
| --- | --- |
| name, line | Part identifier and opening declaration |
| height | Positive extrusion height |
| volume_mm3 | Decimal volume of one local part in cubic millimetres |
| teeth | Number of teeth or zero for a plain profile |
| vertices | Local `[x,y,z]` positions. The first half is the bottom profile and the second half repeats it at the top. |
| faces | Outward triangles as three vertex indices |
| bounds | Starts of the rings plus the end of the last ring. Ring zero is counterclockwise in plan, holes clockwise. Each closes implicitly. |
| datums | Named local frames. Each record has a name and a pose. Index zero is the origin. |

## Poses and inputs

`parameters` and `motors` contain records with a name, line and current value. Motors additionally have inclusive low and high limits. The `instances` array follows placement order. Each record has a name, line, part index, reference, pose, drive and mate. A single unplaced component gets a synthetic instance at line zero.

A pose is `[x,y,z,angle]`. Rotate around Z then translate. Round the rotated XY coordinates to nearest micrometres, with half units going away from zero. The exported pose includes active motor contributions. To reproduce a different pose, visit the instances in order.

1. For a null drive the shift is zero. Otherwise the drive holds `[motorIndex,numerator,denominator]`. Multiply the motor value by this ratio and round to nearest millidegree, again with ties away from zero.
2. With no mate, start from the reference pose and add the shift to its angle.
3. Otherwise read `[parentIndex,remoteDatumIndex,localDatumIndex,offset]` from the mate. Transform the remote datum through the already posed parent. Add offset and shift to its world angle and subtract the local datum angle.
4. Rotate the local datum position by the new angle and subtract this rounded vector from the world position of the remote datum. That difference is the new translation.

`contacts` contains only nonseparated pairs at the exported pose. Each record is `[firstInstance,secondInstance,classification,axialSpan]`. See the [contact classes](releases/v0.4.0.md).

## Optional trail

The trail object names motor, instance and datum by index. Each entry in samples is `[motorAngle,x,y,z,worldAngle]`. The box contains the world low and high XYZ corners over the sampled assembly positions. Each event is `[firstInstance,secondInstance,startFrame,endFrame,peakAxialSpan]` for one run of overlapping samples. Frame bounds are inclusive. The affected count includes each frame with any overlap once. These observations apply at the discrete angles in the export and with the other motors and placements unchanged.

## Names and stock

The optional design identifier is empty for anonymous models. Motors have a unit of `deg`, `min` or `s`. The motor value, limits and first field of each trail sample count thousandths of that unit. An integer ratio multiplies the input by degrees per unit. Poses and joint offsets remain in millidegrees. The resolved drive on a coupled wheel includes the tooth-count ratio.

If a part has assigned stock, material contains its name, color is a six-digit RGB code prefixed by #, and mass_g gives the local stock weight in grams. Body placement leaves this mass unchanged.
