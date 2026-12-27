/** The browser's storage can be full, blocked or turned off. Then the site forgets, and nothing breaks. */
const careful = (open, unsaved) => {
  const box = {
    get: key => {
      if (unsaved?.has(key)) return unsaved.get(key);
      try {
        return open().getItem(key);
      } catch {
        return null;
      }
    },
    set: (key, value) => {
      try {
        open().setItem(key, value);
        unsaved?.delete(key);
      } catch {
        unsaved?.set(key, value);
      }
    },
    remove: key => {
      unsaved?.delete(key);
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
/** The same place as `storage`, but what cannot be saved is remembered until the page is left. */
export const pageStorage = careful(() => localStorage, new Map());
