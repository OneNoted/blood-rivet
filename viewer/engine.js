export class Refused extends Error {
    constructor({message, line, instance}) {
        super(message);
        this.line = line;
        this.instance = instance;
    }
}

export class Engine {
    static async load(bytes) {
        const {instance} = await WebAssembly.instantiate(bytes, {});
        return new Engine(instance.exports);
    }
    constructor(exports) {
        exports.__wasm_call_ctors?.();
        this.exports = exports;
        this.session = exports.rivet_open();
    }
    ask(request) {
        const {memory, blood_alloc, blood_free, rivet_ask, rivet_reply} = this.exports;
        const lend = (size, use) => {
            const at = blood_alloc(size, 16) >>> 0;
            if (!at) throw new RangeError("Rivet is out of memory");
            try {
                return use(at);
            } finally {
                blood_free(at, size);
            }
        };
        const text = new TextEncoder().encode(JSON.stringify(request));
        const size = lend(text.length, at => {
            new Uint8Array(memory.buffer, at, text.length).set(text);
            try {
                return rivet_ask(this.session, at, text.length) >>> 0;
            } catch {
                this.session = this.exports.rivet_open();
                throw new Refused({message: "Rivet cannot finish this model"});
            }
        });
        return lend(Math.max(1, size), at => {
            rivet_reply(this.session, at, size);
            return new Uint8Array(memory.buffer, at, size).slice();
        });
    }
    read(request) {
        const reply = JSON.parse(new TextDecoder().decode(this.ask(request)));
        if (reply.error) throw new Refused(reply.error);
        return reply;
    }
    build(source, changes = [], watch = {}) {
        return this.read({ask: "build", source, changes, ...watch});
    }
    pose(motors) {
        return this.read({ask: "pose", motors});
    }
    export(format, instances = []) {
        const bytes = this.ask({ask: "export", format, instances});
        if (bytes[0] === 123) throw new Refused(JSON.parse(new TextDecoder().decode(bytes)).error);
        return bytes;
    }
}
