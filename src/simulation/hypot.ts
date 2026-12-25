/** Several times faster than Math.hypot, whose overflow protection is not needed at terrarium scale. */
export const hypot = (x: number, y: number) => Math.sqrt(x * x + y * y);
