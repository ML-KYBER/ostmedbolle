const TO_SEA = 'bmo-til-havet';
const FROM_SEA = 'bmo-fra-havet';

const remember = change => {
  try {
    change(sessionStorage);
  } catch (error) {
    return;
  }
};

export const arrive = () => remember(kept => kept.removeItem(TO_SEA));

export const backToTown = () => {
  remember(kept => kept.setItem(FROM_SEA, '1'));
  location.href = '/';
};
