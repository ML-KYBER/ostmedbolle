export const rideState = page =>
  page.evaluate(() => {
    const ride = window.bolletaarn.page.ride;
    return { active: ride.active, ...(ride.state || {}) };
  });

/** Waits until the ride down is this many seconds old, or over. */
export const rideFor = (page, seconds) =>
  page.waitForFunction(
    s => !window.bolletaarn.page.ride.active || window.bolletaarn.page.ride.state.time >= s,
    seconds,
    { timeout: 120000, polling: 100 },
  );
