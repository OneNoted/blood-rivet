# Check the fit

Contacts are decided on the solids as they are drawn, with every circle a polygon, and on whole micrometres.

## At one pose

```console
$ build/rivet clash examples/indicator.riv angle=125
first,second,contact,z_span_mm
face,lower,face,0.000
lower,pointer,face,0.000
pointer,upper,face,0.000
$ build/rivet gap examples/indicator.riv axle pointer
first,second,contact,plan_mm,axial_mm,gap_mm
axle,pointer,apart,0.135731,0.000000,0.135731
```

`clash` lists the pairs that touch: `face` on a common plane, `side` along their walls, `touch` where only edges or corners meet, and `overlap` where they share space. With an overlap the exit status is 4.

`gap` measures the shortest distance between two pieces, holes included. The pointer has 0.15 mm of room on paper. Between the corners of the two polygons only 0.136 mm are left.

## While a motor runs

```sh
build/rivet sweep examples/arm.riv swing 70
```

`sweep` lists the contacts at each of 71 positions of the arm. Let the arm go past its stop, and its axles and links collide from -64 to -56 degrees, although both ends of the range are free. The exit status is 4 then:

```sh
build/rivet sweep examples/arm.riv swing 90 lowerStop=-90 || echo "status $?"
```

## A required clearance

`gauge` compares the gap between two pieces with the least you accept, over the range of a motor:

```console
$ build/rivet gauge examples/ram.riv turn 3 carriage anvil 5
frame,angle_deg,first,second,contact,required_mm,gap_mm,result,ax_mm,ay_mm,az_mm,bx_mm,by_mm,bz_mm
0,0.000,carriage,anvil,apart,5.000,4.000000,fail,156.000000,-4.000000,9.500000,160.000000,-4.000000,9.500000
1,120.000,carriage,anvil,apart,5.000,32.708000,pass,127.292000,-4.000000,9.500000,160.000000,-4.000000,9.500000
2,240.000,carriage,anvil,apart,5.000,32.708000,pass,127.292000,-4.000000,9.500000,160.000000,-4.000000,9.500000
3,360.000,carriage,anvil,apart,5.000,4.000000,fail,156.000000,-4.000000,9.500000,160.000000,-4.000000,9.500000
```

The last six columns are the two closest points. The exit status is 4 if any row fails, so a script can use it. A gap that equals the requirement passes. An overlap always fails.

These commands look at the positions you ask for and not between them. Take more steps, up to 720, where a gap is narrow. Tolerances of manufacture are not included: ask for a larger gap instead.

[The studio](studio.md) shows the same measurements as a curve and in the model.
