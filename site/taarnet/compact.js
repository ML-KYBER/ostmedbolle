const COMPACT = '(max-width: 699px), (orientation: landscape) and (max-height: 520px)';

export const isCompact = () => matchMedia(COMPACT).matches;
