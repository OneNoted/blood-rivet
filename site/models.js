const teeth = (name, instance, words) => ({name, words, unit: "teeth", at: [instance, "origin"]});
const size = (name, at, words) => ({name, words, unit: "mm", at});
const onCircle = (radius, degrees, height) => [radius * Math.cos(degrees * Math.PI / 180), radius * Math.sin(degrees * Math.PI / 180), height];

export const models = {
    gears: {
        title: "Gear pair",
        view: [-24, 50],
        speed: 1000,
        span: ["first", "second"],
        handles: [teeth("pinionTeeth", "first", "Pinion"), teeth("wheelTeeth", "second", "Wheel")]
    },
    ram: {
        title: "Press",
        view: [-24, 50],
        speed: 60000,
        trail: {motor: "turn", intervals: 120, instance: "rod", datum: "mid"},
        gauge: {first: "carriage", second: "anvil", gap: "5"},
        handles: [size("eccentric", ["flywheel", "crank"], "Crank"), size("punch", ["carriage", "tip"], "Ram")]
    },
    meridian: {
        title: "Clock",
        view: [-14, 62],
        speed: 12000,
        handles: [{motor: 0, words: "Time", unit: "", step: 5, at: ["hours", "tip"]}, size("toothStock", ["transfer", "origin"], "Wheels")]
    },
    handwheel: {
        title: "Handwheel",
        view: [-24, 50],
        handles: [
            {name: "spokes", words: "Spokes", unit: "", at: get => onCircle((get("size") + get("holeRadius")) / 2, 210, get("stock"))},
            size("size", get => onCircle(get("size"), -60, get("stock")), "Radius")
        ]
    }
};

export const watched = ({trail, gauge} = {}) => trail ? {trail, gauge} : {};
