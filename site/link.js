const through = (bytes, stream) => new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer();

export async function pack(order) {
    const bytes = new Uint8Array(await through(JSON.stringify(order), new CompressionStream("deflate-raw")));
    return btoa(Array.from(bytes, b => String.fromCharCode(b)).join("")).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

export async function unpack(text) {
    const bytes = Uint8Array.from(atob(text.replaceAll("-", "+").replaceAll("_", "/")), c => c.charCodeAt(0));
    const {source, trail, gauge} = JSON.parse(new TextDecoder().decode(await through(bytes, new DecompressionStream("deflate-raw"))));
    if (typeof source !== "string") throw new TypeError("This link holds no model");
    return {source, ...trail && {trail}, ...gauge && {gauge}};
}
