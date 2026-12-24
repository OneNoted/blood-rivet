# Gears

```sh
build/rivet mesh examples/gears.riv first second
build/rivet mesh examples/gears.riv first second wheelTeeth=41 slack=0.05
build/rivet gears examples/gears.riv
```

## The tooth

`gear X Y MODULE TEETH THINNING SEGMENTS [ANGLE]` is an outline. Bores, slots and windows can follow.

- The module is the pitch diameter divided by the number of teeth, in millimetres. Two gears mesh if their modules are equal. The distance between their shafts is `module*(a+b)/2`.
- The flanks are involutes with a pressure angle of 20 degrees, each drawn with 2 to 16 straight segments.
- Thinning removes that length of arc from each tooth at the pitch circle, half from each side. Two gears thinned by 0.12 mm have 0.24 mm of backlash.
- A tooth is one module high above the pitch circle and 1.25 modules deep below it.
- The angle points the middle of one tooth, counted from positive X.

A gear needs at least 18 teeth. With fewer, a real cutter would undercut the flank, and Rivet doesn't draw undercuts. It doesn't draw root fillets either, and it knows nothing about strength.

## Teeth that meet

To put a tooth of one gear into a gap of the other, turn the second one by `180-180/teeth`:

```text
place second wheel centers 0 0 180-180/wheelTeeth
```

`mesh` checks two gears as they stand:

```console
$ build/rivet mesh examples/gears.riv first second
driver=first follower=second ratio=-20/45
center_mm=65.000000 nominal_mm=65.000000
working_pressure_deg=20.000000 contact_ratio=1.646344
backlash_mm=0.240000 phase_error_mm=0.000000
root_clearance_mm=0.500000 face_width_mm=8.000 contact=apart
```

The contact ratio is the average number of tooth pairs that carry the load. `contact=apart` means that the teeth stand in the middle of their backlash. The exit status is 4 if the pair doesn't fit.

## Trains

`couple DRIVER FOLLOWER` turns the second gear by the first at the ratio of the teeth. The follower must have no motor of its own. Gears that are mated on one shaft turn together, so a train can go on from there.

[meridian.riv](../examples/meridian.riv) is a clock of 23 pieces. Its minute wheel has 24 teeth and turns a wheel with 72. A pinion with 20 teeth on the same shaft turns the hour wheel with 80, back on the first axis. 72/24 times 80/20 is 12.

```sh
build/rivet train examples/meridian.riv
build/rivet view examples/meridian.riv clock.html time=145
```

`train` runs `mesh` on every coupled pair. The motor `time` counts minutes, so 145 is 02:25.

## Weight

`material brass 8.5 D9A856` names a density in grams per cubic centimetre and a colour. `use brass` inside a part applies it.

```sh
build/rivet mass examples/meridian.riv
```

lists the mass, centre of mass and moment of inertia about Z for each piece and for the whole.
