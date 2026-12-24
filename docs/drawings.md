# Drawings and boards

All sheets are landscape A4 in SVG. Open them in a browser and print them without scaling. The scale stands in the lower right corner.

## One part

```sh
build/rivet draw examples/flange.riv flange.svg
build/rivet draw examples/indicator.riv washer.svg --part washer
```

The sheet has a plan with dimensions, a section, the parameters and the centres of the cuts. The table has room for seven cuts and nine parameters and says so if there are more.

## An assembly

```sh
build/rivet plate examples/arm.riv arm.svg y 0 swing=20
build/rivet plate examples/ram.riv ram.svg y 0
```

`plate` draws the plan and a section at the plane you name: `y 0` is the plane where Y is zero. The key lists up to twelve pieces with their colours, heights and angles, and a count of overlaps.

`section` gives the same cut as CSV, one row for each stretch of material:

```console
$ build/rivet section examples/flange.riv y 0
axis,offset_mm,start_mm,end_mm,length_mm,thickness_mm
y,0.000,-38.000000,-30.200000,7.800000,5.000
y,0.000,-23.800000,-12.000000,11.800000,5.000
y,0.000,12.000000,23.800000,11.800000,5.000
y,0.000,30.200000,38.000000,7.800000,5.000
```

## A stroke

```sh
build/rivet diagram examples/ram.riv stroke.svg turn 90 carriage
```

plots the position of a slider and the pressure angle of its rod over the range of a motor.

## Outlines for a cutter

```sh
build/rivet export examples/adjuster.riv arm.dxf
build/rivet export examples/adjuster.riv outline.svg
```

Both hold the outline at full size as closed paths, inner cuts first. The DXF puts them on the layers INNER and OUTER. Some programs ignore the unit in a DXF file, so check one length after the import: this arm is 120 mm long. The width of the cut is not compensated. Your cutting software does that.

## Many parts on a board

```sh
build/rivet nest examples/reducer.riv 270 145 2 4 --sets 3
build/rivet map examples/reducer.riv pick.svg 1 270 145 2 4 --sets 3
build/rivet sheet examples/reducer.riv board.dxf 1 270 145 2 4 --sets 3
```

The four numbers are the width and height of the board, the distance between pieces, and the distance to the edge. Six gears fit on one board and use 38.43% of it.

`nest` lists where each piece goes. `map` draws one board with a numbered list to pick from, twelve pieces to a page (`--page 2`). `sheet` writes the paths of one board at full size. Give all three the same numbers.

Pieces of different material or thickness go on different boards. Each piece may be turned by 90 degrees, unless you add `--grain`. The pieces are placed by their rectangles, largest first, so holes stay empty and a better layout may exist. A run takes up to 256 pieces.
