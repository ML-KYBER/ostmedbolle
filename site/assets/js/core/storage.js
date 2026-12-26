/** The browser's storage can be full, blocked or turned off. Then the site forgets, and nothing breaks. */
const careful = open => {
  const box = {
    get: key => {
      try {
        return open().getItem(key);
      } catch {
        return null;
      }
    },
    set: (key, value) => {
      try {
        open().setItem(key, value);
      } catch {}
    },
    remove: key => {
      try {
        open().removeItem(key);
      } catch {}
    },
    /** What lies there as JSON, and null when it is missing or cannot be read. */
    read: key => {
      try {
        return JSON.parse(box.get(key));
      } catch {
        return null;
      }
    },
    write: (key, value) => box.set(key, JSON.stringify(value)),
  };
  return box;
};

export const storage = careful(() => localStorage);
export const tabStorage = careful(() => sessionStorage);
