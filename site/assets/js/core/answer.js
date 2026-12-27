/** What an endpoint answered, or null: a network's login page and a page about maintenance also say 200. */
export const readAnswer = async response => {
  const data = await response.json().catch(() => null);
  return data && typeof data === 'object' ? data : null;
};
