export const between = (low, high) => low + Math.random() * (high - low);

export const unit = value => Math.min(1, Math.max(0, Number.isFinite(value) ? value : 0));

export const lerp = (from, to, amount) => from + (to - from) * unit(amount);
