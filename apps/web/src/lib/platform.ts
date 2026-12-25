const isMac = /Mac|iPhone|iPad/.test(navigator.userAgent);
/** The main modifier key as printed on this person's keyboard. */
export const MOD = isMac ? '⌘' : 'Ctrl';
