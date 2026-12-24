const SUN = [-0.55, -0.75];
const GAP = 6000;

export function shadows(color) {
    return (ctx, w, h, camera, grid, visible) => {
        ctx.clearRect(0, 0, w, h);
        if (!visible.length) return;
        const floor = Math.min(...visible.map(({body}) => body.box.low[2])) - GAP;
        ctx.save();
        ctx.translate(w / 2, h / 2);
        ctx.fillStyle = color;
        for (const {body, vertices} of visible) {
            const {rings, height} = body.part;
            const count = vertices.length / 2;
            const steps = Math.max(1, Math.ceil(height * camera.scale / 4));
            ctx.beginPath();
            for (let k = 0; k <= steps; k++) {
                const lift = body.pose[2] - floor + height * k / steps;
                const cast = vertices.slice(0, count).map(([x, y]) => camera.project([x - SUN[0] * lift, y + SUN[1] * lift, floor]));
                ctx.beginPath();
                for (let r = 0; r + 1 < rings.length; r++) {
                    for (let i = rings[r]; i < rings[r + 1]; i++) {
                        if (i === rings[r]) ctx.moveTo(cast[i][0], cast[i][1]);
                        else ctx.lineTo(cast[i][0], cast[i][1]);
                    }
                    ctx.closePath();
                }
                ctx.fill("evenodd");
            }
        }
        ctx.restore();
    };
}
