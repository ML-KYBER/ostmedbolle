import { make } from '../../assets/js/core/elements.js';
import { LAND } from '../game/lines.js';
import { byId, holdsHorn, onTap } from './elements.js';

export const createPrompt = ({ onAction, say }) => {
  const prompt = byId('tilbud');
  let promptAction = null;

  onTap(prompt, event => {
    const pick = event.target.closest('button');
    if (pick && promptAction) promptAction(pick.dataset.valg);
  });
  prompt.setAttribute('aria-label', LAND.go);

  return {
    ask(choices, action) {
      const key = choices ? choices.map(choice => choice.label).join('|') : '';
      if (prompt.dataset.key === key) {
        promptAction = action;
        return;
      }
      prompt.dataset.key = key;
      promptAction = action;
      prompt.hidden = !choices;
      prompt.replaceChildren(
        ...(choices ?? []).map(({ id, label, soft, hold }) => {
          const button = make('button', `knap${soft ? ' lys' : ''}${hold ? ' hold' : ''}`, label);
          button.type = 'button';
          button.dataset.valg = id;
          if (hold) holdsHorn(button, onAction);
          return button;
        }),
      );
      if (choices) say(choices.map(choice => choice.label).join(', '));
    },
    answer(id) {
      if (!prompt.hidden) promptAction?.(id ?? prompt.querySelector('button')?.dataset.valg);
    },
    setPull(share, strain) {
      prompt.style.setProperty('--fyld', share.toFixed(3));
      prompt.style.setProperty('--spaending', strain.toFixed(3));
      prompt.classList.toggle('stram', strain > 0.72);
    },
    asking: () => !prompt.hidden,
  };
};
