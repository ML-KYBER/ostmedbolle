export const FIELD_OF_VIEW = 42;
export const CAMERA_DISTANCE = 6;
export const TAN_HALF_VIEW = Math.tan((FIELD_OF_VIEW / 2) * (Math.PI / 180));

export const visibleSpan = aspect => CAMERA_DISTANCE * TAN_HALF_VIEW * Math.min(aspect, 1.8);
