export const genders = ['Boy', 'Surprise', 'Girl'];

export const traits = {
  eyes: { label: 'Eye color', options: ['Blue', 'Green', 'Brown', 'Hazel'] },
  skin: { label: 'Skin tone', options: ['Fair', 'Medium', 'Deep'] },
  hair: { label: 'Hair color', options: ['Blonde', 'Brown', 'Black', 'Red'] },
  length: { label: 'Hair length', options: ['Bald', 'Short', 'Long', 'Wild'] },
};

export const defaultAvatar = Object.freeze({ eyes: 'Blue', skin: 'Medium', hair: 'Brown', length: 'Wild' });

export function validAvatar(avatar) {
  return !!avatar && Object.keys(avatar).length === Object.keys(traits).length &&
    Object.entries(traits).every(([key, { options }]) => options.includes(avatar[key]));
}

export function describeAvatar(gender, avatar) {
  const hair = avatar.length === 'Bald' ? 'Bald' : avatar.length + ' ' + avatar.hair.toLowerCase() + ' hair';
  return [gender, avatar.eyes + ' eyes', avatar.skin + ' skin', hair,
    ...(avatar.length === 'Wild' ? ['Beard and earrings'] : [])].join(' · ');
}

export function paintAvatar(element, gender, avatar) {
  if (!element.firstChild) {
    element.innerHTML = `<span class="avatar-base"></span>
      <span class="avatar-iris left"></span><span class="avatar-iris right"></span>
      <span class="avatar-hair"></span><span class="avatar-beard"></span><span class="avatar-earrings"></span>`;
  }
  Object.assign(element.dataset, avatar, { gender });
}
