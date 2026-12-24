export const el = id => document.getElementById(id);

export const shown = n => Number(n.toFixed(3)).toString();

export const unitSymbol = unit => unit === "deg" ? "°" : " " + unit;

export function timeDisplay(value, unit) {
    const total = Math.round(Math.abs(value) * (unit === "min" ? 60 : 1) / 1000);
    const two = n => String(n).padStart(2, "0");
    return (value < 0 ? "-" : "") + two(Math.floor(total / 3600)) + ":" + two(Math.floor(total / 60) % 60) + ":" + two(total % 60);
}

export function info(id, entries) {
    el(id).replaceChildren(...entries.flatMap(([label, value]) => {
        const name = document.createElement("dt");
        const data = document.createElement("dd");
        name.textContent = label;
        data.textContent = value;
        return [name, data];
    }));
}

export function numberField(label, value, change) {
    const row = document.createElement("label");
    const input = document.createElement("input");
    Object.assign(input, {type: "number", min: "-1000", max: "1000", step: "0.001", required: true, value});
    input.onchange = () => {
        if (input.reportValidity()) change(Math.round(input.valueAsNumber * 1000), input);
        else input.value = value;
    };
    row.append(label, input);
    return row;
}

export function saveAs(filename, content, type = "text/plain") {
    const link = document.createElement("a");
    const url = URL.createObjectURL(content instanceof Blob ? content : new Blob([content], {type}));
    link.href = url;
    link.download = filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export async function unpack(text) {
    const bytes = Uint8Array.from(atob(text.trim()), c => c.charCodeAt(0));
    return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
}
